"""Sentinel AI service.

Internal FastAPI microservice used by the Express API for:
  - AI scenario generation and validation (FR-05)
  - AI chatbot and feedback (FR-09)
  - Adaptive mastery / phishing classification (ML track)

This service is not exposed publicly. The Express API is the only
public entry point.
"""

from fastapi import FastAPI

from .config import settings

app = FastAPI(
    title=settings.app_name,
    version="0.1.0",
    description="Internal AI/ML service for the Sentinel cyber-awareness platform.",
)


@app.get("/health")
async def health() -> dict[str, str]:
    """Liveness probe used by deployment and the Express API."""
    return {
        "status": "ok",
        "service": settings.app_name,
        "environment": settings.environment,
    }


@app.get("/")
async def root() -> dict[str, str]:
    """Small discovery response for local development."""
    return {
        "service": settings.app_name,
        "docs": "/docs",
        "health": "/health",
    }
