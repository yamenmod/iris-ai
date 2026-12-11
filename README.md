# IRIS

**See. Understand. Remember. Act.**

IRIS is a local-first multimodal assistant for Windows. Phase 2 adds optional,
real-time object detection to the React dashboard. The webcam remains owned by
the browser; when detection is explicitly started, sampled frames travel over a
localhost-only WebSocket to the local FastAPI service and are processed by
Ultralytics YOLO26n.

## Features

- Dark, responsive React + TypeScript dashboard built with Vite.
- Opt-in browser webcam preview, with independent detection start/stop controls.
- Local YOLO26n object detection with bounding boxes, labels, and confidence.
- Adjustable confidence threshold, live object list, FPS, inference latency,
  object count, and active CPU/GPU device.
- NVIDIA CUDA inference when available, with CPU fallback.
- Frames are processed in memory only; IRIS does not save or record them.
- WebSocket and API development servers bind to loopback; frames are not sent
  to external services.

## Prerequisites

- Windows 10 or later.
- Node.js 20.19+ (Node.js 22 LTS recommended) and npm.
- Python 3.12 and the Python launcher (`py`). Python 3.14 is not used for this
  environment.
- An NVIDIA GPU and a current NVIDIA driver for CUDA acceleration. CPU
  inference is supported if CUDA is unavailable.
- A webcam for preview and detection.
- Several gigabytes of free disk space for the Python environment and model.

## Run locally

Open two PowerShell terminals from the repository root.

### 1. Create the Python environment and start the API

The CUDA-enabled PyTorch wheel is large. Choose a drive with enough free space;
this example puts the environment on `D:`. Change the path if needed.

```powershell
py -3.12 -m venv D:\iris-ai-phase2-venv
& D:\iris-ai-phase2-venv\Scripts\Activate.ps1
cd backend
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

The first detection session downloads `yolo26n.pt` into `backend\models\`.
Internet access is needed for this first download; the weights are ignored by
Git. Camera frames are not involved in that download.
The first inference also performs model warm-up and can take longer than later
frames.

The API health endpoint is <http://127.0.0.1:8000/api/health>. Interactive API
documentation is at <http://127.0.0.1:8000/docs>.

### 2. Start the dashboard

In another terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open <http://127.0.0.1:5173>. Vite proxies `/api` and WebSocket traffic to the
local FastAPI service. The browser camera permission prompt appears only after
you select **Start preview**.

### Check CUDA and model availability

With the Python environment activated, run:

```powershell
python -c "import torch; print('PyTorch:', torch.__version__); print('CUDA available:', torch.cuda.is_available()); print('GPU:', torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'CPU fallback')"
```

The pinned PyTorch wheel includes the CUDA 12.8 runtime; a separate CUDA
toolkit/`nvcc` installation is not required. A compatible NVIDIA driver is
required. IRIS reports the device it actually uses in the detection panel.

## Privacy and data flow

- Camera capture is off until **Start preview** is selected and browser
  permission is granted.
- With preview alone, the video stays in the browser and is not sent to the API.
- With **Start detection**, the browser scales frames to at most 640 pixels on
  the long edge, JPEG-encodes them, and sends up to five frames per second to
  the local FastAPI WebSocket.
- Only one frame is in flight at a time. The backend validates and decodes each
  frame in memory, runs local inference, and returns boxes and metrics. It does
  not write frames to disk.
- The Vite and FastAPI servers are configured to bind to loopback; detection
  rejects browser origins other than the local dashboard.
- Stop detection to stop frame transfer; stop the preview to release the
  camera. Disconnecting the camera also stops detection.

## Verify the setup

From `frontend`:

```powershell
npm run build
npm run lint
```

From `backend` with the Python environment activated:

```powershell
python -m pytest
```

## Architecture

```text
Browser (React + Vite, 127.0.0.1:5173)
  ├─ Camera preview: navigator.mediaDevices.getUserMedia
  ├─ JPEG samples (max 640 px, up to 5 FPS, one in flight)
  │      └─ /api/detection/ws ── Vite proxy ──> FastAPI (127.0.0.1:8000)
  │                                          └─ YOLO26n (CUDA or CPU)
  └─ Detection boxes, labels, and metrics <── WebSocket response
```

The browser owns camera permissions, live preview, and frame sampling. A
WebSocket is used for local frame transport because the browser already owns
the stream and can send only sampled frames. The backend performs one inference
at a time and responds before the browser submits its next frame, avoiding
unbounded buffering. Detection is lazily initialized on demand, separate from
the health endpoint, so normal dashboard startup does not load a model.

## Model and dependency licenses

Review these terms before distributing IRIS or embedding the model:

| Component | License |
| --- | --- |
| Ultralytics YOLO26 code and pretrained `yolo26n.pt` weights | AGPL-3.0 by default; see the [Ultralytics licensing page](https://www.ultralytics.com/license). Ultralytics offers an Enterprise license for use cases that cannot comply with AGPL. |
| PyTorch and torchvision | BSD-3-Clause |
| OpenCV native library | Apache-2.0 |
| `opencv-python` Python packaging | MIT |
| FastAPI | MIT |
| Uvicorn | BSD-3-Clause |
| React and Vite | MIT |

This table covers the direct runtime components, not every transitive package.
Check the license files and notices for all dependencies before redistribution.
The model license is a release constraint; this project does not grant an
alternative license for Ultralytics code or weights.

## Project layout

```text
frontend/                 React + TypeScript + Vite application
  src/components/          Dashboard and camera preview
  src/hooks/               Camera detection WebSocket lifecycle
  src/lib/                 API client and typed detection protocol
backend/                  FastAPI service and Python tests
  app/api/routes/          Health and detection WebSocket routes
  app/services/            Lazy local YOLO inference service
  models/                  Downloaded model weights (Git-ignored)
docs/ROADMAP.md            Completed and planned phases
```

## Current scope

This phase does not implement visual question answering, Ollama integration,
voice recognition, facial recognition, persistent visual memory, gesture
recognition, screen capture, or computer automation. See
[docs/ROADMAP.md](docs/ROADMAP.md) for what is planned next.
