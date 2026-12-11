# IRIS roadmap

IRIS is being developed in small, privacy-first phases. The capabilities below
are planned work, not claims about the current implementation.

## Phase 1 — Foundation

- [x] React, TypeScript, and Vite dashboard.
- [x] FastAPI service and health endpoint.
- [x] Frontend-to-backend development proxy.
- [x] Opt-in browser webcam preview with start/stop controls.
- [x] No default camera recording or frame upload.
- [x] Basic automated backend test and setup documentation.

## Phase 2 — Local perception

- Add a local inference interface and model configuration.
- Evaluate Ollama and local vision-language models for visual question
  answering.
- Add optional object detection only after measuring hardware compatibility.
- Keep inference requests local and make model activity visible in the UI.

## Phase 3 — Visual memory

- Design a SQLite-backed, user-controlled visual memory model.
- Make retention, deletion, and capture opt-in and explicit.
- Add tests for persistence, retention, and deletion behavior.

## Phase 4 — Voice and gestures

- Evaluate local speech recognition and speech output.
- Explore hand gesture recognition with a local computer-vision pipeline.
- Keep microphone and camera activation explicit, visible, and stoppable.

## Phase 5 — Screen understanding

- Add a user-triggered screen capture workflow.
- Clearly show when screen content is being inspected and what is retained.

## Phase 6 — Controlled computer automation

- Define a narrow, permissioned action model with user confirmation for
  consequential actions.
- Add auditability, cancellation, and safe failure behavior before expanding
  automation capabilities.

## Later — Desktop packaging

- Evaluate Electron packaging after the local web application and permissions
  model are stable.

## Principles for every phase

- Local-first inference; no paid API dependency.
- No camera or microphone recording by default.
- Clear, revocable permissions and visible sensor state.
- Modular interfaces with automated tests and user-facing documentation.
- Windows compatibility without requiring dedicated AI hardware.
