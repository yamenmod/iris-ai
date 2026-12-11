import asyncio
import logging
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import cv2
import numpy as np
from numpy.typing import NDArray

logger = logging.getLogger(__name__)

MODEL_NAME = "yolo26n.pt"
MODEL_PATH = Path(__file__).resolve().parents[2] / "models" / MODEL_NAME
MAX_FRAME_BYTES = 1_000_000
MAX_FRAME_PIXELS = 640 * 640


@dataclass(frozen=True)
class DetectedObject:
    x1: float
    y1: float
    x2: float
    y2: float
    label: str
    confidence: float


@dataclass(frozen=True)
class DetectionBatch:
    width: int
    height: int
    latency_ms: float
    detections: list[DetectedObject]


def decode_jpeg(payload: bytes) -> NDArray[np.uint8]:
    if not payload:
        raise ValueError("The camera sent an empty frame.")
    if len(payload) > MAX_FRAME_BYTES:
        raise ValueError("Frame exceeds the 1 MB size limit.")
    if not payload.startswith(b"\xff\xd8\xff"):
        raise ValueError("Frame is not a valid JPEG image.")

    frame = cv2.imdecode(np.frombuffer(payload, dtype=np.uint8), cv2.IMREAD_COLOR)
    if frame is None:
        raise ValueError("Frame is not a valid JPEG image.")

    height, width = frame.shape[:2]
    if width > 1280 or height > 1280 or width * height > MAX_FRAME_PIXELS:
        raise ValueError("Frame dimensions exceed the 640 × 640 pixel limit.")
    return frame


class DetectionService:
    def __init__(self) -> None:
        self.state = "not_loaded"
        self.device = "cpu"
        self.device_name = "CPU"
        self.error_message: str | None = None
        self._model: Any | None = None
        self._load_lock = asyncio.Lock()
        self._inference_lock = asyncio.Lock()

    async def ensure_loaded(self) -> None:
        if self._model is not None:
            return

        async with self._load_lock:
            if self._model is not None:
                return

            self.state = "loading"
            self.error_message = None
            try:
                model, device, device_name = await asyncio.to_thread(self._load_model)
            except Exception as exc:
                self.state = "error"
                self.error_message = str(exc)
                logger.exception("Could not initialize the local YOLO model")
                raise RuntimeError(f"Model initialization failed: {exc}") from exc

            self._model = model
            self.device = device
            self.device_name = device_name
            self.state = "ready"

    @staticmethod
    def _load_model() -> tuple[Any, str, str]:
        import torch
        from ultralytics import YOLO

        MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
        model = YOLO(str(MODEL_PATH))

        try:
            if torch.cuda.is_available():
                torch.cuda.init()
                torch.empty(1, device="cuda:0")
                torch.cuda.synchronize()
                return model, "cuda:0", torch.cuda.get_device_name(0)
        except (RuntimeError, OSError) as exc:
            logger.warning("CUDA initialization failed; using CPU inference: %s", exc)

        return model, "cpu", "CPU (CUDA unavailable)"

    async def infer(self, frame: NDArray[np.uint8], confidence: float) -> DetectionBatch:
        if self._model is None:
            raise RuntimeError("The detection model has not been initialized.")

        async with self._inference_lock:
            started_at = time.perf_counter()
            try:
                detections = await asyncio.to_thread(
                    self._predict_sync,
                    frame,
                    confidence,
                )
            except Exception as exc:
                logger.exception("Local object detection inference failed")
                raise RuntimeError(f"Inference failed: {exc}") from exc

            latency_ms = (time.perf_counter() - started_at) * 1000
            height, width = frame.shape[:2]
            return DetectionBatch(
                width=width,
                height=height,
                latency_ms=round(latency_ms, 1),
                detections=detections,
            )

    def _predict_sync(
        self,
        frame: NDArray[np.uint8],
        confidence: float,
    ) -> list[DetectedObject]:
        if self._model is None:
            raise RuntimeError("The detection model has not been initialized.")

        try:
            results = self._model.predict(
                source=frame,
                conf=confidence,
                device=self.device,
                imgsz=640,
                save=False,
                verbose=False,
            )
        except (RuntimeError, OSError):
            if self.device == "cpu":
                raise

            logger.exception("GPU inference failed; retrying on the CPU")
            self.device = "cpu"
            self.device_name = "CPU fallback (GPU inference failed)"
            results = self._model.predict(
                source=frame,
                conf=confidence,
                device="cpu",
                imgsz=640,
                save=False,
                verbose=False,
            )

        detections: list[DetectedObject] = []
        for result in results:
            boxes = result.boxes
            if boxes is None:
                continue

            coordinates = boxes.xyxy.detach().cpu().tolist()
            class_ids = boxes.cls.detach().cpu().tolist()
            confidences = boxes.conf.detach().cpu().tolist()
            names = result.names

            for coordinates_for_box, class_id, score in zip(
                coordinates,
                class_ids,
                confidences,
                strict=True,
            ):
                label = names.get(int(class_id), str(int(class_id)))
                detections.append(
                    DetectedObject(
                        x1=float(coordinates_for_box[0]),
                        y1=float(coordinates_for_box[1]),
                        x2=float(coordinates_for_box[2]),
                        y2=float(coordinates_for_box[3]),
                        label=str(label),
                        confidence=float(score),
                    )
                )

        return detections


detection_service = DetectionService()
