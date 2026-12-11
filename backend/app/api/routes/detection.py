import logging
import time
from collections import deque
from typing import Literal

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field, ValidationError

from app.services.detector import MAX_FRAME_BYTES, decode_jpeg, detection_service

logger = logging.getLogger(__name__)
router = APIRouter()

ALLOWED_ORIGINS = {
    "http://localhost:5173",
    "http://127.0.0.1:5173",
}


class StartDetectionMessage(BaseModel):
    type: Literal["start"]
    confidence: float = Field(ge=0.05, le=0.95)


class ConfidenceMessage(BaseModel):
    type: Literal["confidence"]
    confidence: float = Field(ge=0.05, le=0.95)


def _frames_per_second(frame_times: deque[float]) -> float:
    if len(frame_times) < 2:
        return 0.0
    duration = frame_times[-1] - frame_times[0]
    if duration <= 0:
        return 0.0
    return round((len(frame_times) - 1) / duration, 1)


@router.websocket("/detection/ws")
async def detection_websocket(websocket: WebSocket) -> None:
    origin = websocket.headers.get("origin")
    if origin not in ALLOWED_ORIGINS:
        await websocket.close(code=1008, reason="IRIS detection is localhost-only.")
        return

    await websocket.accept()
    await websocket.send_json({"type": "status", "status": "loading"})

    try:
        start_message = StartDetectionMessage.model_validate(
            await websocket.receive_json()
        )
        await detection_service.ensure_loaded()
    except WebSocketDisconnect:
        return
    except (ValidationError, ValueError):
        await websocket.send_json(
            {
                "type": "error",
                "fatal": True,
                "message": "Invalid detection settings. Confidence must be from 0.05 to 0.95.",
            }
        )
        await websocket.close(code=1008)
        return
    except RuntimeError as exc:
        await websocket.send_json(
            {"type": "error", "fatal": True, "message": str(exc)}
        )
        await websocket.close(code=1011)
        return

    await websocket.send_json(
        {
            "type": "ready",
            "model": "YOLO26n",
            "device": detection_service.device,
            "device_name": detection_service.device_name,
            "confidence": start_message.confidence,
        }
    )

    frame_times: deque[float] = deque(maxlen=30)
    confidence = start_message.confidence

    try:
        while True:
            message = await websocket.receive()
            if message["type"] == "websocket.disconnect":
                break

            frame_bytes = message.get("bytes")
            if frame_bytes is None:
                text = message.get("text")
                if text is None:
                    continue
                try:
                    settings = ConfidenceMessage.model_validate_json(text)
                except ValidationError:
                    await websocket.send_json(
                        {
                            "type": "error",
                            "fatal": False,
                            "message": "Invalid confidence setting.",
                        }
                    )
                    continue

                confidence = settings.confidence
                await websocket.send_json(
                    {"type": "configured", "confidence": confidence}
                )
                continue

            if len(frame_bytes) > MAX_FRAME_BYTES:
                await websocket.send_json(
                    {
                        "type": "error",
                        "fatal": False,
                        "message": "Frame exceeds the 1 MB size limit.",
                    }
                )
                continue

            try:
                frame = decode_jpeg(frame_bytes)
                batch = await detection_service.infer(frame, confidence)
            except ValueError as exc:
                await websocket.send_json(
                    {"type": "error", "fatal": False, "message": str(exc)}
                )
                continue
            except RuntimeError as exc:
                await websocket.send_json(
                    {"type": "error", "fatal": True, "message": str(exc)}
                )
                await websocket.close(code=1011)
                return

            frame_times.append(time.perf_counter())
            await websocket.send_json(
                {
                    "type": "result",
                    "frame_width": batch.width,
                    "frame_height": batch.height,
                    "latency_ms": batch.latency_ms,
                    "fps": _frames_per_second(frame_times),
                    "object_count": len(batch.detections),
                    "device": detection_service.device,
                    "device_name": detection_service.device_name,
                    "detections": [
                        {
                            "x1": item.x1,
                            "y1": item.y1,
                            "x2": item.x2,
                            "y2": item.y2,
                            "label": item.label,
                            "confidence": item.confidence,
                        }
                        for item in batch.detections
                    ],
                }
            )
    except WebSocketDisconnect:
        return
