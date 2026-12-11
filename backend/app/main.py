from fastapi import FastAPI

from app.api.routes.detection import router as detection_router
from app.api.routes.health import router as health_router

app = FastAPI(title="IRIS API", version="0.1.0")
app.include_router(health_router, prefix="/api")
app.include_router(detection_router, prefix="/api")
