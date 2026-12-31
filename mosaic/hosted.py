"""Optional local Compose service. No private import or analysis body is cached."""

import os
import time
import json
import logging
import psycopg
from redis.asyncio import Redis
from redis.exceptions import RedisError
from fastapi import HTTPException, Query
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from api.index import app

cache = Redis.from_url(
    os.environ["REDIS_URL"], socket_timeout=2, socket_connect_timeout=2
)
logger = logging.getLogger("uvicorn.error")


@app.middleware("http")
async def budget(request, call_next):
    path = request.url.path
    if not path.startswith(("/api/v1/analyze", "/api/v1/month/", "/api/v1/tiles/")):
        return await call_next(request)
    start = time.monotonic()
    key = f"quota:{int(time.time() // 60)}"
    try:
        async with cache.pipeline(transaction=True) as tx:
            count, _ = await tx.incr(key).expire(key, 90).execute()
    except RedisError:
        return JSONResponse({"detail": "Quota service unavailable"}, 503)
    if count > 120:
        return JSONResponse(
            {"detail": "Request budget reached"}, 429, headers={"Retry-After": "60"}
        )
    response = await call_next(request)
    logger.info(
        "atlas %s",
        json.dumps(
            dict(
                status=response.status_code, ms=round((time.monotonic() - start) * 1000)
            )
        ),
    )
    return response


@app.get("/api/v1/tiles/{city}/{period}")
async def cells(
    city: str,
    period: str,
    west: float = Query(ge=-180, le=180),
    south: float = Query(ge=-85, le=85),
    east: float = Query(ge=-180, le=180),
    north: float = Query(ge=-85, le=85),
):
    if not 0 < east - west <= 2 or not 0 < north - south <= 2:
        raise HTTPException(422, "Select a local extent up to two degrees")
    async with await psycopg.AsyncConnection.connect(connect_timeout=4) as db:
        result = await db.execute("SELECT version FROM active WHERE city=%s", (city,))
        row = await result.fetchone()
        if not row:
            raise HTTPException(404, "Unknown archive")
        version = row[0]
        key = json.dumps([city, version, period, west, south, east, north])
        hit = await cache.get(key)
        if hit:
            return json.loads(hit)
        result = await db.execute(
            """SELECT latitude, longitude, sum(n) FROM cells
          WHERE city=%s AND version=%s AND period=%s AND position && ST_MakeEnvelope(%s,%s,%s,%s,4326)
          GROUP BY latitude,longitude HAVING sum(n)>=5 ORDER BY latitude,longitude LIMIT 1201""",
            (city, version, period, west, south, east, north),
        )
        rows = await result.fetchall()
    if len(rows) > 1200:
        raise HTTPException(422, "Zoom in to select fewer cells")
    out = dict(
        version=version,
        city=city,
        period=period,
        points=[dict(lat=y, lng=x, count=n) for y, x, n in rows],
    )
    await cache.setex(key, 300, json.dumps(out))
    return out


@app.get("/workspace")
def workspace():
    return FileResponse("dist/index.html")


app.mount("/", StaticFiles(directory="dist", html=True), name="web")
