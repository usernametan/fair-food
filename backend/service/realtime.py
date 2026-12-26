"""WebSocket connection manager & privacy-safe realtime broadcast hub."""

from __future__ import annotations

import asyncio
from typing import Any

from fastapi import WebSocket

from database import utcnow

ALLOWED_EVENT_TYPES = {
    "batch.created",
    "request.created",
    "batch.allocated",
    "allocation.updated",
    "engine_config.updated",
}

# Strict allowlist of non-sensitive fields permitted on the public /ws channel.
SAFE_WS_FIELDS = {
    "batch_id",
    "allocation_id",
    "status",
    "request_count",
}


def build_safe_event(event_type: str, data: dict[str, Any] | None = None) -> dict[str, Any]:
    """Construct a sanitized lightweight event payload safe for all connected portals."""
    payload: dict[str, Any] = {
        "event": event_type,
        "timestamp": utcnow().isoformat(),
    }
    if data:
        for key in SAFE_WS_FIELDS:
            if key in data and data[key] is not None:
                payload[key] = data[key]
    return payload


class RealtimeHub:
    """In-process WebSocket broadcast manager (swappable with Redis Pub/Sub in production)."""

    def __init__(self) -> None:
        self._connections: set[WebSocket] = set()
        self._loop: asyncio.AbstractEventLoop | None = None

    @property
    def connection_count(self) -> int:
        return len(self._connections)

    def set_event_loop(self, loop: asyncio.AbstractEventLoop | None) -> None:
        self._loop = loop

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        self._connections.add(websocket)
        try:
            self._loop = asyncio.get_running_loop()
        except RuntimeError:
            pass

    def disconnect(self, websocket: WebSocket) -> None:
        self._connections.discard(websocket)

    async def broadcast_event(
        self, event_type: str, data: dict[str, Any] | None = None
    ) -> dict[str, Any]:
        message = build_safe_event(event_type, data)
        if not self._connections:
            return message

        stale: list[WebSocket] = []
        for ws in list(self._connections):
            try:
                await ws.send_json(message)
            except Exception:
                stale.append(ws)
        for ws in stale:
            self._connections.discard(ws)
        return message

    def publish_sync(self, event_type: str, data: dict[str, Any] | None = None) -> dict[str, Any]:
        """Schedule a broadcast safely from synchronous route handlers or services."""
        message = build_safe_event(event_type, data)
        if not self._connections:
            return message

        try:
            running_loop = asyncio.get_running_loop()
            running_loop.create_task(self.broadcast_event(event_type, data))
            return message
        except RuntimeError:
            pass

        if self._loop is not None and self._loop.is_running():
            asyncio.run_coroutine_threadsafe(self.broadcast_event(event_type, data), self._loop)
        return message


realtime_hub = RealtimeHub()
