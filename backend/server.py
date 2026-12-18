from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).parent / ".env")

import os
import asyncio
from urllib.parse import urlparse
import logging
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from starlette.middleware.cors import CORSMiddleware

from core import client, ensure_indexes, logger
from seed import seed_admin, seed_demo
from storage import init_storage
import routes_auth
import routes_booking
import routes_clinical
import routes_admin
import routes_misc

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")

app = FastAPI(title="CareFlow API")
for r in (routes_auth, routes_booking, routes_clinical, routes_admin, routes_misc):
    app.include_router(r.router)

_allowed = os.environ.get("CORS_ORIGINS", os.environ.get("FRONTEND_URL", "")).split(",")
ALLOWED_ORIGINS = [o.strip() for o in _allowed if o.strip()]


@app.middleware("http")
async def origin_guard(request: Request, call_next):
    origin = request.headers.get("origin")
    host = request.headers.get("x-forwarded-host") or request.headers.get("host", "")
    same_site = origin and urlparse(origin).netloc == host.split(",")[0].strip()
    if request.method in ("POST", "PUT", "PATCH", "DELETE") and origin and not same_site and origin not in ALLOWED_ORIGINS:
        return JSONResponse({"detail": "Origin not allowed"}, status_code=403)
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    if request.url.path.startswith("/api/"):
        response.headers.setdefault("Cache-Control", "no-store")
    return response


@app.exception_handler(Exception)
async def unhandled(request: Request, exc: Exception):
    logger.exception("Unhandled error on %s", request.url.path)
    return JSONResponse({"detail": "Something went wrong. Please try again."}, status_code=500)


app.add_middleware(CORSMiddleware, allow_credentials=True, allow_origins=ALLOWED_ORIGINS, allow_methods=["*"], allow_headers=["*"])


@app.get("/api/")
async def root():
    return {"service": "CareFlow API", "status": "ok"}


@app.on_event("startup")
async def startup():
    await ensure_indexes()
    await seed_admin()
    if os.environ.get("SEED_DEMO_DATA", "false").lower() == "true":
        await seed_demo()
    try:
        await asyncio.to_thread(init_storage)
    except Exception as e:
        logger.error("Storage init failed: %s", e)


@app.on_event("shutdown")
async def shutdown():
    client.close()
