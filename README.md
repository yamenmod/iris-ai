# IRIS

**See. Understand. Remember. Act.**

IRIS is a local-first multimodal assistant for Windows. This repository contains
the Phase 1 foundation: a React dashboard, an opt-in browser webcam preview, and
a small FastAPI service health check. AI models, recording, and inference are
intentionally out of scope for this phase.

## Phase 1 features

- Dark, responsive React + TypeScript dashboard built with Vite.
- Start/stop controls for a live webcam preview.
- Backend health status, checked on load and every 15 seconds.
- Explicit camera permission handling and useful error messages.
- No recording, storage, audio capture, or camera frames sent to the backend.

## Prerequisites

- Windows 10 or later.
- Node.js 20.19+ (Node.js 22 LTS recommended) and npm.
- Python 3.11+ and the Python launcher (`py`).
- A webcam for the optional preview. Camera access is granted by the browser.

## Run locally

Open two PowerShell terminals from the repository root.

### 1. Start the API

```powershell
cd backend
py -3 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

The health endpoint is available at <http://127.0.0.1:8000/api/health>.
Interactive API documentation is at <http://127.0.0.1:8000/docs>.

### 2. Start the dashboard

```powershell
cd frontend
npm install
npm run dev
```

Open the local URL printed by Vite (normally <http://localhost:5173>). The Vite
development server forwards `/api` requests to the local FastAPI service. Use
`localhost` or `127.0.0.1` so the browser permits webcam access.

### Camera privacy

The camera is off until **Start preview** is selected. The browser requests
camera permission at that point. Video is rendered directly in the browser;
IRIS does not record it, store it, or transmit frames to the backend. Select
**Stop preview** or close the page to stop the camera tracks. If no camera is
available or permission is denied, the dashboard displays an explanation.

## Verify the setup

From `frontend`:

```powershell
npm run build
npm run lint
```

From `backend` after activating `.venv`:

```powershell
python -m pytest
```

## Architecture

```text
Browser (React + Vite)
  ├─ Camera preview: navigator.mediaDevices.getUserMedia (browser only)
  └─ /api/health ── Vite development proxy ──> FastAPI (127.0.0.1:8000)
```

The frontend owns camera permission and preview; the API currently owns only
the health route. Keeping the camera stream in the browser avoids creating a
server-side video pipeline or silently transmitting private frames. The API is
split into route modules so later local capabilities can be added without
coupling them to the dashboard. The Vite proxy keeps local development
same-origin and avoids enabling broad cross-origin access.

## Development environment baseline

The initial workspace check found Node.js 22.21.0, npm 10.9.4, Python 3.14.0,
an Intel Core i5-13400F, 31.8 GB of RAM, and an NVIDIA GeForce RTX 4060 Ti.
Ollama was not installed. No camera device was reported by the Windows camera
device query; webcam preview availability should be confirmed in the browser.
No AI or GPU dependencies are required for Phase 1.

## Project layout

```text
frontend/                 React + TypeScript + Vite application
  src/components/          Reusable dashboard components
  src/lib/                 Frontend API client
backend/                  FastAPI service and Python tests
  app/api/routes/          Versioned-by-prefix API route modules
  tests/                   Backend tests
docs/ROADMAP.md            Planned phases and scope
```

