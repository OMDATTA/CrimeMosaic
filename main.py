import asyncio
import base64
import hashlib
import hmac
import ipaddress
import json
import os
import secrets
import time
from collections import OrderedDict
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

import numpy as np
import onnxruntime as ort
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding
from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from PIL import Image

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent
ASSETS_DIR = BASE_DIR / "assets"
JSON_DIR = ASSETS_DIR / "json"
MODELS_DIR = BASE_DIR / "models"
TEMPLATES_DIR = BASE_DIR / "templates"

ENV = os.getenv("APP_ENV", "production").lower()
IS_PROD = ENV == "production"
APP_NAME = os.getenv("APP_NAME", "FundusGuardAI")
APP_TOKEN = os.getenv("APP_TOKEN", "")
HMAC_SECRET = os.getenv("HMAC_SECRET", "change-this-in-env").encode("utf-8")


RAW_PUBLIC_KEY_B64 = os.getenv("APP_PUBLIC_KEY_B64", "")
RAW_PUBLIC_KEY_PEM = os.getenv("APP_PUBLIC_KEY_PEM", "")

# Rate-limit & abuse-control tuning
RATE_WINDOW_SEC = 60
MAX_REQUESTS_PER_WINDOW = 100
INFERENCE_MAX_PER_WINDOW = 25
TEMP_BLOCK_SEC = 60
MAX_TRACKED_IPS = 10_000
MAX_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB


def load_json_file(path: Path, default: dict[str, Any]) -> dict[str, Any]:
    if not path.exists():
        return default
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


ERROR_LOG: dict[str, Any] = load_json_file(
    JSON_DIR / "error_log.json",
    {
        "RATE_LIMITED": {"status": 429, "message": "Too many requests. Please slow down."},
        "TEMP_BLOCKED": {"status": 429, "message": "Temporary cooldown active. Try again shortly."},
        "INVALID_FILE": {"status": 400, "message": "Invalid or unsupported image file."},
        "FILE_TOO_LARGE": {"status": 413, "message": "Uploaded file exceeds size limit."},
        "UNAUTHORIZED": {"status": 401, "message": "Unauthorized request."},
        "INFERENCE_ERROR": {"status": 500, "message": "Model inference failed."},
    },
)
UTILS_DATA: dict[str, Any] = load_json_file(JSON_DIR / "utilis.json", {})


def app_error(code: str, extra_detail: str | None = None) -> JSONResponse:
    entry = ERROR_LOG.get(code, {"status": 500, "message": "Unexpected error."})
    status_code = int(entry.get("status", 500))
    payload: dict[str, Any] = {
        "ok": False,
        "error_code": code,
        "message": entry.get("message", "Error"),
    }
    if extra_detail and not IS_PROD:
        payload["debug"] = extra_detail
    return JSONResponse(status_code=status_code, content=payload)


def load_public_key():
    pem_data = ""
    if RAW_PUBLIC_KEY_B64:
        pem_data = base64.b64decode(RAW_PUBLIC_KEY_B64).decode("utf-8")
    elif RAW_PUBLIC_KEY_PEM:
        pem_data = RAW_PUBLIC_KEY_PEM.replace("\\n", "\n")
    if not pem_data:
        return None
    return serialization.load_pem_public_key(pem_data.encode("utf-8"))


PUBLIC_KEY = load_public_key()


def verify_rsa_signature(message: str, signature_b64: str) -> bool:
    """Example asymmetric verification using a public key from env."""
    if not PUBLIC_KEY or not signature_b64:
        return False
    try:
        sig = base64.b64decode(signature_b64)
        PUBLIC_KEY.verify(
            sig,
            message.encode("utf-8"),
            padding.PKCS1v15(),
            hashes.SHA256(),
        )
        return True
    except Exception:
        return False


def sign_hmac(payload: str) -> str:
    return hmac.new(HMAC_SECRET, payload.encode("utf-8"), hashlib.sha256).hexdigest()


def verify_hmac(payload: str, signature: str) -> bool:
    expected = sign_hmac(payload)
    return hmac.compare_digest(expected, signature)


def _parse_ip(raw: str | None) -> str | None:
    if not raw:
        return None
    val = raw.strip().strip('"')
    # Strip IPv4:port if present (like my. "203.0.113.9:41234")
    if val.count(":") == 1 and "." in val:
        val = val.rsplit(":", 1)[0]
    try:
        return str(ipaddress.ip_address(val))
    except ValueError:
        return None


def get_client_ip(request: Request, trusted_proxy_hops: int = 1) -> str:
    direct_ip = _parse_ip(request.client.host if request.client else None) or "0.0.0.0"
    on_vercel = bool(request.headers.get("x-vercel-id")) or os.getenv("VERCEL") == "1"
    trust_xff = on_vercel or os.getenv("TRUST_PROXY_HEADERS", "false").lower() == "true"

    xff = request.headers.get("x-forwarded-for")
    if not trust_xff or not xff:
        return direct_ip

    valid_chain = [ip for p in xff.split(",") if (ip := _parse_ip(p)) is not None]
    if not valid_chain:
        return direct_ip

    idx = max(0, len(valid_chain) - max(1, trusted_proxy_hops))
    return valid_chain[idx]


class BoundedRateLimiter:
    """Per-instance sliding/windowed rate limiter with bounded memory and TTL eviction."""

    def __init__(self, max_entries: int = MAX_TRACKED_IPS) -> None:
        self.max_entries = max_entries
        # bucket_key -> [window_start_ts, count, temp_blocked_until_ts]
        self._buckets: OrderedDict[str, list[float]] = OrderedDict()

    def _evict_expired(self, now: float) -> None:
        expired_keys = [
            k
            for k, state in self._buckets.items()
            if (now - state[0] > RATE_WINDOW_SEC * 2) and (now > state[2])
        ]
        for k in expired_keys:
            self._buckets.pop(k, None)

        while len(self._buckets) >= self.max_entries:
            self._buckets.popitem(last=False)

    def check(self, key: str, limit: int, cooldown_sec: int = TEMP_BLOCK_SEC) -> tuple[bool, str | None]:
        now = time.monotonic()
        self._evict_expired(now)

        state = self._buckets.get(key)
        if state is None:
            self._buckets[key] = [now, 1.0, 0.0]
            return True, None

        self._buckets.move_to_end(key)
        window_start, count, blocked_until = state

        if now < blocked_until:
            return False, "TEMP_BLOCKED"

        if now - window_start >= RATE_WINDOW_SEC:
            state[0] = now
            state[1] = 1.0
            state[2] = 0.0
            return True, None

        state[1] = count + 1.0
        if state[1] > limit:
            state[2] = now + cooldown_sec
            return False, "RATE_LIMITED"

        return True, None


rate_limiter = BoundedRateLimiter()


# --- Our ONNX Model Sessions ---

class ONNXModels:
    dbscan: ort.InferenceSession | None = None
    kmeans: ort.InferenceSession | None = None


onnx_models = ONNXModels()


def _load_session(model_path: Path) -> ort.InferenceSession | None:
    if not model_path.exists():
        return None
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = int(os.getenv("ORT_INTRA_THREADS", "1"))
    opts.inter_op_num_threads = 1
    opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
    return ort.InferenceSession(str(model_path), sess_options=opts, providers=["CPUExecutionProvider"])


@asynccontextmanager
async def lifespan(app: FastAPI):
    onnx_models.dbscan = _load_session(MODELS_DIR / "dbscan.onnx")
    onnx_models.kmeans = _load_session(MODELS_DIR / "k_mean.onnx")
    yield


app = FastAPI(
    title=APP_NAME,
    lifespan=lifespan,
    docs_url=None if IS_PROD else "/docs",
    redoc_url=None if IS_PROD else "/redoc",
    openapi_url=None if IS_PROD else "/openapi.json",
)

allowed_origins = (
    [origin.strip() for origin in os.getenv("ALLOWED_ORIGINS", "").split(",") if origin.strip()]
    if IS_PROD
    else [
        "http://127.0.0.1:5000",
        "http://127.0.0.1:8081",
        "http://localhost:8081",
    ]
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-From-App"],
)

if ASSETS_DIR.exists():
    app.mount("/assets", StaticFiles(directory=str(ASSETS_DIR)), name="assets")

templates = Jinja2Templates(directory=str(TEMPLATES_DIR))


@app.middleware("http")
async def security_middleware(request: Request, call_next):
    nonce = base64.b64encode(secrets.token_bytes(16)).decode("ascii")
    request.state.csp_nonce = nonce

    client_ip = get_client_ip(request, trusted_proxy_hops=1)
    request.state.client_ip = client_ip

    auth_header = request.headers.get("authorization", "")
    bearer_token = auth_header.split(" ", 1)[1].strip() if auth_header.lower().startswith("bearer ") else ""
    is_app_request = bool(APP_TOKEN) and (
        request.headers.get("x-from-app") == APP_NAME or bearer_token == APP_TOKEN
    )
    request.state.is_app_request = is_app_request

    # Reject obviously oversized Content-Length early
    content_length = request.headers.get("content-length")
    if content_length and content_length.isdigit() and int(content_length) > MAX_UPLOAD_BYTES + 64 * 1024:
        return app_error("FILE_TOO_LARGE")

    # Apply rate limit (stricter on inference endpoints)
    is_infer_route = request.url.path.startswith("/api/predict")
    limit = INFERENCE_MAX_PER_WINDOW if is_infer_route else MAX_REQUESTS_PER_WINDOW
    bucket_key = f"{'infer' if is_infer_route else 'web'}:{client_ip}"
    allowed, err_code = rate_limiter.check(bucket_key, limit=limit)
    if not allowed:
        resp = app_error(err_code or "RATE_LIMITED")
        resp.headers["Retry-After"] = str(TEMP_BLOCK_SEC)
        return resp

    try:
        response = await call_next(request)
    except HTTPException as exc:
        return JSONResponse(status_code=exc.status_code, content={"ok": False, "message": exc.detail})
    except Exception as exc:
        return app_error("INFERENCE_ERROR" if is_infer_route else "UNAUTHORIZED", str(exc))

    # Security & CSP headers
    # I need to figure it out why its sometime broke
    connect_sources = ["'self'", "https://ws-us3.pusher.com", "wss://ws-us3.pusher.com"]
    if not IS_PROD:
        connect_sources.extend(["http://127.0.0.1:5000", "http://127.0.0.1:8081"])

    frame_ancestors = "'self' https://vercel.live file: app: blob:"
    if is_app_request and not IS_PROD:
        frame_ancestors += " http://127.0.0.1:8081 http://localhost:8081"

    csp = "; ".join([
        "default-src 'self'",
        f"script-src 'self' 'nonce-{nonce}' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://cdn.tailwindcss.com",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net",
        "font-src 'self' data: https://fonts.gstatic.com",
        "img-src 'self' data: https: blob:",
        f"connect-src {' '.join(connect_sources)}",
        f"frame-ancestors {frame_ancestors}",
        "base-uri 'self'",
        "form-action 'self'",
    ])

    response.headers["Content-Security-Policy"] = csp
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "SAMEORIGIN"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    if IS_PROD:
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"

    return response


def preprocess_image_for_onnx(raw_bytes: bytes, size: tuple[int, int] = (224, 224)) -> np.ndarray:
    with Image.open(io.BytesIO(raw_bytes)) as img:
        img.verify()
    with Image.open(io.BytesIO(raw_bytes)) as img:
        rgb = img.convert("RGB").resize(size)
        arr = np.asarray(rgb, dtype=np.float32) / 255.0
        # Adjust channel order/normalization to match your Colab training pipeline
        arr = np.transpose(arr, (2, 0, 1))
        return np.expand_dims(arr, axis=0)


def _run_onnx_sync(session: ort.InferenceSession, tensor: np.ndarray) -> list[Any]:
    input_name = session.get_inputs()[0].name
    outputs = session.run(None, {input_name: tensor})
    return [out.tolist() if hasattr(out, "tolist") else out for out in outputs]




@app.get("/", response_class=HTMLResponse)
async def index_page(request: Request):
    return templates.TemplateResponse(
        "index.html",
        {
            "request": request,
            "nonce": request.state.csp_nonce,
            "app_name": APP_NAME,
            "utils": UTILS_DATA,
        },
    )


@app.get("/workspace", response_class=HTMLResponse)
async def workspace_page(request: Request):
    return templates.TemplateResponse(
        "workspace.html",
        {
            "request": request,
            "nonce": request.state.csp_nonce,
            "app_name": APP_NAME,
            "utils": UTILS_DATA,
        },
    )


@app.post("/api/predict/{model_name}")
async def predict_image(model_name: str, file: UploadFile = File(...)):
    model_map = {
        "dbscan": onnx_models.dbscan,
        "kmeans": onnx_models.kmeans,
    }
    session = model_map.get(model_name.lower())
    if session is None:
        return app_error("INVALID_FILE", f"Unknown or unloaded model: {model_name}")

    if not file.content_type or not file.content_type.startswith("image/"):
        return app_error("INVALID_FILE")

    raw_bytes = await file.read()
    if not raw_bytes:
        return app_error("INVALID_FILE")
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        return app_error("FILE_TOO_LARGE")

    try:
        tensor = await asyncio.to_thread(preprocess_image_for_onnx, raw_bytes)
        predictions = await asyncio.to_thread(_run_onnx_sync, session, tensor)
    except Exception as exc:
        return app_error("INFERENCE_ERROR", str(exc))

    return {
        "ok": True,
        "model": model_name.lower(),
        "filename": file.filename,
        "outputs": predictions,
    }
  
