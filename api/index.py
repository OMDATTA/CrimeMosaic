"""CrimeMosaic public API. No raw incident upload endpoint."""

from datetime import date
from time import monotonic
from typing import Literal

import httpx
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from mosaic.analysis import Analysis, analyze
from mosaic.sources import CITIES, aggregate, url
from mosaic.workspaces import accounts, budget, metrics, router

app = FastAPI(
    title="CrimeMosaic",
    version="2.0",
    docs_url=None,
    openapi_url="/api/openapi.json",
    redoc_url=None,
)


app.include_router(router)


@app.middleware("http")
async def measured(request: Request, call_next):
    if not request.url.path.startswith("/api/"):
        return await limits(request, call_next)
    start = monotonic()
    status = 500
    try:
        response = await limits(request, call_next)
        status = response.status_code
        return response
    finally:
        metrics.observe(status, monotonic() - start)


async def limits(request: Request, call_next):
    if request.url.path.startswith(
        (
            "/api/v1/analyze",
            "/api/v1/workspaces",
            "/api/v1/admin/",
            "/api/v1/month/",
            "/api/v1/tiles/",
        )
    ) and not budget.allow(request.client.host if request.client else "unknown"):
        return JSONResponse(
            {"detail": "Request limit reached."}, 429, headers={"Retry-After": "60"}
        )
    if request.method in {"POST", "PUT"}:
        if request.headers.get("content-type", "").split(";")[0] != "application/json":
            return JSONResponse({"detail": "Use aggregate JSON."}, 415)
        size = request.headers.get("content-length", "")
        if not size.isdigit() or int(size) > 300000:
            return JSONResponse(
                {"detail": "Send a bounded analysis under 300 KB."}, 413
            )
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers.setdefault("Cache-Control", "no-store")
    return response


@app.exception_handler(RequestValidationError)
async def invalid(request, exc):
    return JSONResponse({"detail": exc.errors()[0]["msg"]}, 422)


@app.get("/api/v1/health")
@app.get("/api/v1/ready")
def health():
    return {
        "service": "CrimeMosaic",
        "version": app.version,
        "models": ["dbscan", "kmeans"],
        "serverBookmarks": bool(accounts()),
        "sources": list(CITIES),
    }


@app.post("/api/v1/analyze")
def compare(data: Analysis):
    return analyze(data)


@app.get("/api/v1/month/{city}/{month}")
async def retrieve(city: Literal["chi", "sf", "lon"], month: str, response: Response):
    try:
        first = date.fromisoformat(month + "-01")
        if len(month) != 7 or first.year < 2018 or first >= date.today().replace(day=1):
            raise ValueError
    except ValueError:
        raise HTTPException(422, "Choose a completed month from 2018 onwards.")
    try:
        async with httpx.AsyncClient(timeout=18, follow_redirects=False) as client:
            result = await client.get(url(city, month))
            result.raise_for_status()
            rows, excluded = aggregate(city, month, result.text)
    except (ValueError, KeyError, TypeError, httpx.HTTPError) as exc:
        raise HTTPException(
            502,
            "No usable release for this month. Try an earlier month or the bundled archive.",
        ) from exc
    response.headers["Cache-Control"] = "public, max-age=300, s-maxage=3600"
    return {
        "rows": rows,
        "excluded": excluded,
        "dy": CITIES[city][4],
        "dx": CITIES[city][5],
    }
