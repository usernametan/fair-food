"""FastAPI application entrypoint with CORS, logging, error handling, and health check."""

from __future__ import annotations

import asyncio
from collections.abc import AsyncGenerator, Callable
from contextlib import asynccontextmanager
import logging
import os
from pathlib import Path
import sys
import threading
import time

BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from config import settings
from controller.admin_controller import router as admin_router
from controller.auth_controller import router as auth_router
from controller.provider_controller import router as provider_router
from controller.taker_controller import router as taker_router
from controller.ws_controller import router as ws_router
from database import SessionLocal, init_db_tables
from seed import seed_database
from service.realtime import realtime_hub
from service.scheduler import run_scheduler_tick, scheduler_loop


def configure_logging() -> logging.Logger:
    level = getattr(logging, settings.LOG_LEVEL.upper(), logging.INFO)
    logging.basicConfig(
        level=level,
        format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
    )
    return logging.getLogger("fairfood")


logger = configure_logging()


def create_app(
    *,
    init_db: bool = True,
    enable_seed: bool | None = None,
    enable_scheduler: bool | None = None,
    scheduler_interval_seconds: float | None = None,
    session_factory: Callable[[], Session] | None = None,
) -> FastAPI:
    should_seed = settings.SEED_DB if enable_seed is None else enable_seed
    if enable_scheduler is None:
        if settings.is_vercel and "RUN_SCHEDULER" not in os.environ:
            should_run_scheduler = False
        else:
            should_run_scheduler = settings.RUN_SCHEDULER
    else:
        should_run_scheduler = enable_scheduler
    interval = (
        float(settings.SCHEDULER_INTERVAL_SECONDS)
        if scheduler_interval_seconds is None
        else float(scheduler_interval_seconds)
    )
    sf = session_factory or SessionLocal
    bootstrap_lock = threading.Lock()
    bootstrapped = False
    tick_lock = threading.Lock()
    last_tick_at = 0.0

    def maybe_run_serverless_tick() -> None:
        nonlocal last_tick_at
        if should_run_scheduler or not settings.is_vercel:
            return
        now_mono = time.monotonic()
        if now_mono - last_tick_at < max(1.0, interval):
            return
        if not tick_lock.acquire(blocking=False):
            return
        try:
            if time.monotonic() - last_tick_at < max(1.0, interval):
                return
            last_tick_at = time.monotonic()
            with sf() as db:
                run_scheduler_tick(db)
        except Exception:
            logger.exception("Error during serverless on-demand scheduler tick")
        finally:
            tick_lock.release()

    def ensure_bootstrapped() -> None:
        nonlocal bootstrapped
        if bootstrapped or not init_db:
            return
        with bootstrap_lock:
            if bootstrapped:
                return
            init_db_tables()
            if should_seed:
                with sf() as db:
                    seed_database(db)
            bootstrapped = True

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncGenerator[None, None]:
        realtime_hub.set_event_loop(asyncio.get_running_loop())
        ensure_bootstrapped()

        stop_event = asyncio.Event()
        scheduler_task: asyncio.Task[None] | None = None
        if should_run_scheduler:
            scheduler_task = asyncio.create_task(
                scheduler_loop(sf, max(0.05, interval), stop_event)
            )

        logger.info("FAIR-FOOD backend started")
        try:
            yield
        finally:
            stop_event.set()
            if scheduler_task is not None:
                scheduler_task.cancel()
                try:
                    await scheduler_task
                except asyncio.CancelledError:
                    pass
            realtime_hub.set_event_loop(None)
            logger.info("FAIR-FOOD backend stopped")

    app = FastAPI(
        title="FAIR-FOOD Backend API",
        description="Fair surplus food allocation marketplace with hidden CP-SAT optimizer",
        version="0.1.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.exception_handler(IntegrityError)
    async def integrity_error_handler(_request: Request, exc: IntegrityError) -> JSONResponse:
        logger.warning("Database integrity error: %s", exc.orig)
        return JSONResponse(
            status_code=status.HTTP_409_CONFLICT,
            content={"detail": "Request conflicts with existing data"},
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled server error on %s %s", request.method, request.url.path)
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"detail": "Internal server error"},
        )

    @app.middleware("http")
    async def ensure_db_ready_middleware(request: Request, call_next):
        if init_db and not bootstrapped and request.url.path != "/health":
            ensure_bootstrapped()
        if request.url.path.startswith("/api/"):
            maybe_run_serverless_tick()
        return await call_next(request)

    uploads_dir = settings.resolve_uploads_dir()
    app.mount("/uploads", StaticFiles(directory=str(uploads_dir)), name="uploads")

    app.include_router(auth_router)
    app.include_router(provider_router)
    app.include_router(taker_router)
    app.include_router(admin_router)
    app.include_router(ws_router)

    @app.get("/health", tags=["health"])
    def health_check() -> dict[str, str]:
        return {"status": "ok"}

    return app


app = create_app()
