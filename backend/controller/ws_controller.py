"""WebSocket endpoint (/ws) — delegates connection management to realtime.py."""

from __future__ import annotations

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from service.realtime import realtime_hub

router = APIRouter(tags=["realtime"])


@router.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket) -> None:
    await realtime_hub.connect(websocket)
    try:
        while True:
            text = await websocket.receive_text()
            if text.strip().lower() == "ping":
                await websocket.send_json({"event": "pong"})
    except WebSocketDisconnect:
        realtime_hub.disconnect(websocket)
    except Exception:
        realtime_hub.disconnect(websocket)
