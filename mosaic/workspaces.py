"""Opt-in server bookmarks for a single persistent deployment. Never store incident rows."""

import json
import logging
import os
import re
import secrets
import sqlite3
import threading
import time
from collections import OrderedDict
from contextlib import closing
from typing import Literal
from urllib.parse import parse_qsl, urlencode

from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field, field_validator

router = APIRouter(prefix="/api/v1")
bearer = HTTPBearer(auto_error=False)
log = logging.getLogger("uvicorn.error")
keys = {
    "city",
    "month",
    "mode",
    "category",
    "prior",
    "floor",
    "min",
    "radius",
    "k",
    "match",
}


class Bookmarks(BaseModel):
    views: list[str] = Field(max_length=25)

    @field_validator("views")
    @classmethod
    def validate_links(cls, links):
        result = []
        for link in links:
            if len(link) > 2048 or not link.startswith("/workspace?"):
                raise ValueError("Archive links only")
            args = dict(
                parse_qsl(
                    link.split("?", 1)[1], max_num_fields=12, keep_blank_values=True
                )
            )
            if (
                set(args) - keys
                or not re.fullmatch("[a-z]{2,3}", args.get("city", ""))
                or not re.fullmatch(r"\d{4}(-\d{2})?", args.get("month", ""))
            ):
                raise ValueError("Invalid filters")
            if any(len(v) > 100 for v in args.values()):
                raise ValueError("Filter too long")
            result.append("/workspace?" + urlencode(args))
        return result


class Access(BaseModel):
    token: str = Field(min_length=32, pattern=r"^[A-Za-z0-9_.-]+$")
    role: Literal["analyst", "viewer", "admin"]


def accounts():
    if not (
        os.getenv("ATLAS_VIEW_DB") or os.getenv("ATLAS_VIEW_DSN")
    ) or os.environ.get("VERCEL"):
        return {}
    try:
        data = json.loads(os.environ.get("ATLAS_ACCOUNTS", "{}"))
        users = {k: Access.model_validate(v) for k, v in data.items()}
        if len({v.token for v in users.values()}) != len(users):
            return {}
        return users
    except (TypeError, ValueError, AttributeError):
        return {}


def identify(auth: HTTPAuthorizationCredentials | None = Depends(bearer)):
    users = accounts()
    if not users:
        raise HTTPException(404, "Server bookmarks disabled")
    if auth:
        for user, access in users.items():
            if secrets.compare_digest(access.token.encode(), auth.credentials.encode()):
                return user, access.role
    raise HTTPException(401, "Access token required")


def connect():
    if dsn := os.getenv("ATLAS_VIEW_DSN"):
        try:
            import psycopg

            db = psycopg.connect(
                dsn, connect_timeout=4, options="-c statement_timeout=4000"
            )
        except Exception:
            raise HTTPException(503, "Bookmark storage unavailable") from None
    else:
        db = sqlite3.connect(os.environ["ATLAS_VIEW_DB"], timeout=3)
    db.execute(
        "CREATE TABLE IF NOT EXISTS bookmarks(owner TEXT PRIMARY KEY, payload TEXT NOT NULL)"
    )
    db.commit()
    return db


def query(db, sql, params):
    return db.execute(
        sql if isinstance(db, sqlite3.Connection) else sql.replace("?", "%s"), params
    )


@router.get("/workspaces")
def get_views(identity=Depends(identify)):
    with closing(connect()) as db:
        row = query(
            db, "SELECT payload FROM bookmarks WHERE owner=?", (identity[0],)
        ).fetchone()
    return dict(views=json.loads(row[0]) if row else [], role=identity[1])


@router.put("/workspaces")
def save_views(data: Bookmarks, identity=Depends(identify)):
    if identity[1] == "viewer":
        raise HTTPException(403, "Read-only account")
    with closing(connect()) as db, db:
        if data.views:
            query(
                db,
                "INSERT INTO bookmarks(owner,payload) VALUES (?,?) ON CONFLICT(owner) DO UPDATE SET payload=excluded.payload",
                (identity[0], json.dumps(data.views)),
            )
        else:
            query(db, "DELETE FROM bookmarks WHERE owner=?", (identity[0],))
    log.info("archive bookmarks updated role=%s count=%d", identity[1], len(data.views))
    return data


class Metrics:
    """Fixed-size counters, with no paths, client identifiers or location data."""

    def __init__(self):
        self.lock = threading.Lock()
        self.counts = dict(requests=0, errors=0, limited=0, slow=0)

    def observe(self, status, elapsed):
        with self.lock:
            self.counts["requests"] += 1
            self.counts["errors"] += int(status >= 500)
            self.counts["limited"] += int(status == 429)
            self.counts["slow"] += int(elapsed > 1)

    def snapshot(self):
        with self.lock:
            return self.counts.copy()


metrics = Metrics()


@router.get("/admin/usage")
def usage(identity=Depends(identify)):
    if identity[1] != "admin":
        raise HTTPException(403, "Administrator access required")
    with closing(connect()) as db:
        return dict(
            process=metrics.snapshot(),
            accountsWithBookmarks=db.execute(
                "SELECT count(*) FROM bookmarks"
            ).fetchone()[0],
        )


class Budget:
    """Bounded, process-local bucket. Production edge quotas are independent."""

    def __init__(self, limit=90):
        self.lock = threading.Lock()
        self.buckets = OrderedDict()
        self.limit = limit

    def allow(self, client):
        now = time.monotonic()
        with self.lock:
            start, count = self.buckets.pop(client, (now, 0))
            if now - start >= 60:
                start, count = now, 0
            self.buckets[client] = (start, count + 1)
            if len(self.buckets) > 4096:
                self.buckets.popitem(last=False)
            return count < self.limit


budget = Budget()
