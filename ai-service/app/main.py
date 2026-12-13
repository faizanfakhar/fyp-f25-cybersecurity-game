"""Sentinel AI service.

Internal FastAPI microservice used by the Express API for:
  - AI scenario generation and validation (FR-05)
  - AI chatbot and feedback (FR-09)
  - Adaptive mastery / phishing classification (ML track)

This service is not exposed publicly. The Express API is the only
public entry point.
"""

from fastapi import Depends, FastAPI

from .config import settings
from .models import (
    ChatRequest,
    ChatResponse,
    ScenarioGenerateRequest,
    ScenarioGenerateResponse,
    ScenarioPayload,
    ScenarioValidateResponse,
)
from .providers import chat, generate_scenarios
from .security import require_internal_key

app = FastAPI(
    title=settings.app_name,
    version="0.2.0",
    description="Internal AI/ML service for the Sentinel cyber-awareness platform.",
)

internal_only = [Depends(require_internal_key)]


@app.get("/health")
async def health() -> dict[str, str]:
    """Liveness probe used by deployment and the Express API."""
    return {
        "status": "ok",
        "service": settings.app_name,
        "environment": settings.environment,
    }


@app.get("/")
async def root() -> dict[str, object]:
    """Small discovery response for local development."""
    return {
        "service": settings.app_name,
        "docs": "/docs",
        "health": "/health",
        "features": ["scenario-generation", "scenario-validation", "chat"],
        "aiConfigured": bool(settings.openai_api_key),
    }


@app.post(
    "/v1/scenarios/generate",
    response_model=ScenarioGenerateResponse,
    dependencies=internal_only,
)
async def generate_scenarios_endpoint(
    request: ScenarioGenerateRequest,
) -> ScenarioGenerateResponse:
    """Generate reviewable scenario drafts for the admin content pipeline."""

    return await generate_scenarios(request)


@app.post(
    "/v1/scenarios/validate",
    response_model=ScenarioValidateResponse,
    dependencies=internal_only,
)
async def validate_scenario_endpoint(
    scenario: ScenarioPayload,
) -> ScenarioValidateResponse:
    """Validate one manually authored scenario before it is saved."""

    return ScenarioValidateResponse(valid=True, scenario=scenario)


@app.post("/v1/chat", response_model=ChatResponse, dependencies=internal_only)
async def chat_endpoint(request: ChatRequest) -> ChatResponse:
    """Educational chatbot with direct-answer filtering (FR-09)."""

    return await chat(request)
