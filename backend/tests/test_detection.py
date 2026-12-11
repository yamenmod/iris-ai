import asyncio

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app.api.routes.detection import detection_service
from app.main import app
from app.services.detector import (
    DetectionBatch,
    DetectionService,
    DetectedObject,
    MAX_FRAME_BYTES,
    decode_jpeg,
)

ALLOWED_ORIGIN = "http://localhost:5173"


def jpeg_frame(width: int = 64, height: int = 48) -> bytes:
    success, encoded = cv2.imencode(
        ".jpg",
        np.zeros((height, width, 3), dtype=np.uint8),
    )
    assert success
    return encoded.tobytes()


def test_decode_jpeg_returns_frame_dimensions() -> None:
    frame = decode_jpeg(jpeg_frame())

    assert frame.shape == (48, 64, 3)


@pytest.mark.parametrize(
    ("payload", "message"),
    [
        (b"", "empty frame"),
        (b"not an image", "valid JPEG"),
    ],
)
def test_decode_jpeg_rejects_invalid_payload(payload: bytes, message: str) -> None:
    with pytest.raises(ValueError, match=message):
        decode_jpeg(payload)


def test_decode_jpeg_rejects_frames_over_pixel_limit() -> None:
    with pytest.raises(ValueError, match="dimensions"):
        decode_jpeg(jpeg_frame(width=641, height=640))


def test_decode_jpeg_rejects_frames_over_byte_limit() -> None:
    payload = b"\xff\xd8\xff" + b"x" * MAX_FRAME_BYTES

    with pytest.raises(ValueError, match="1 MB"):
        decode_jpeg(payload)


def test_inference_falls_back_to_cpu(monkeypatch: pytest.MonkeyPatch) -> None:
    class FakeTensor:
        def __init__(self, value: list[list[float]] | list[float]) -> None:
            self.value = value

        def detach(self) -> "FakeTensor":
            return self

        def cpu(self) -> "FakeTensor":
            return self

        def tolist(self) -> list[list[float]] | list[float]:
            return self.value

    class FakeBoxes:
        xyxy = FakeTensor([[1.0, 2.0, 20.0, 30.0]])
        cls = FakeTensor([0.0])
        conf = FakeTensor([0.8])

    class FakeResult:
        boxes = FakeBoxes()
        names = {0: "person"}

    class FakeModel:
        def __init__(self) -> None:
            self.devices: list[str] = []

        def predict(self, *, device: str, **_kwargs: object) -> list[FakeResult]:
            self.devices.append(device)
            if device.startswith("cuda"):
                raise RuntimeError("test GPU failure")
            return [FakeResult()]

    service = DetectionService()
    model = FakeModel()
    service._model = model
    service.device = "cuda:0"
    monkeypatch.setattr(
        "app.services.detector.logger.exception",
        lambda *_args: None,
    )

    result = asyncio.run(service.infer(decode_jpeg(jpeg_frame()), 0.35))

    assert model.devices == ["cuda:0", "cpu"]
    assert service.device == "cpu"
    assert service.device_name == "CPU fallback (GPU inference failed)"
    assert result.detections == [DetectedObject(1.0, 2.0, 20.0, 30.0, "person", 0.8)]


def test_detection_websocket_rejects_non_local_origin() -> None:
    client = TestClient(app)

    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect(
            "/api/detection/ws",
            headers={"origin": "http://example.com"},
        ):
            pass


def test_detection_websocket_returns_local_inference_result(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def ensure_loaded() -> None:
        return None

    async def infer(_frame: np.ndarray, _confidence: float) -> DetectionBatch:
        return DetectionBatch(
            width=64,
            height=48,
            latency_ms=7.5,
            detections=[DetectedObject(1, 2, 20, 30, "person", 0.8)],
        )

    monkeypatch.setattr(detection_service, "ensure_loaded", ensure_loaded)
    monkeypatch.setattr(detection_service, "infer", infer)
    client = TestClient(app)

    with client.websocket_connect(
        "/api/detection/ws",
        headers={"origin": ALLOWED_ORIGIN},
    ) as websocket:
        assert websocket.receive_json() == {"type": "status", "status": "loading"}
        websocket.send_json({"type": "start", "confidence": 0.35})
        assert websocket.receive_json()["type"] == "ready"
        websocket.send_bytes(jpeg_frame())
        result = websocket.receive_json()

    assert result["type"] == "result"
    assert result["frame_width"] == 64
    assert result["frame_height"] == 48
    assert result["object_count"] == 1
    assert result["detections"][0]["label"] == "person"
    assert result["detections"][0]["confidence"] == 0.8


def test_detection_websocket_rejects_invalid_start_settings() -> None:
    client = TestClient(app)

    with client.websocket_connect(
        "/api/detection/ws",
        headers={"origin": ALLOWED_ORIGIN},
    ) as websocket:
        assert websocket.receive_json()["type"] == "status"
        websocket.send_json({"type": "start", "confidence": 1.0})
        error = websocket.receive_json()

    assert error["type"] == "error"
    assert error["fatal"] is True
    assert "confidence" in error["message"].lower()


def test_detection_websocket_reports_model_initialization_failure(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def fail_initialization() -> None:
        raise RuntimeError("model weights unavailable")

    monkeypatch.setattr(detection_service, "ensure_loaded", fail_initialization)
    client = TestClient(app)

    with client.websocket_connect(
        "/api/detection/ws",
        headers={"origin": ALLOWED_ORIGIN},
    ) as websocket:
        assert websocket.receive_json()["type"] == "status"
        websocket.send_json({"type": "start", "confidence": 0.35})
        error = websocket.receive_json()

    assert error["type"] == "error"
    assert error["fatal"] is True
    assert error["message"] == "model weights unavailable"
