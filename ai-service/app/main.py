"""CyberCity AI service.

Internal FastAPI microservice used by the Express API for:
  - scenario variant drafts for admin review (Phase 8, docs/AI.md)
  - Cyber Buddy, the phone chatbot, and one-line debrief tips
  - legacy mission-scenario generation and validation (FR-05)

Nothing here is called during an attack: players only see stored,
admin-approved variants.

This service is not exposed publicly. The Express API is the only
public entry point.
"""

from fastapi import Depends, FastAPI

from . import llm
from .buddy import BuddyRequest, BuddyResponse, TipRequest, TipResponse, buddy_reply, debrief_tip
from .config import settings
from .models import (
    ChatRequest,
    ChatResponse,
    ScenarioGenerateRequest,
    ScenarioGenerateResponse,
    ScenarioPayload,
    ScenarioValidateResponse,
)
from .prompts import load_prompt
from .providers import chat, generate_scenarios
from .security import require_internal_key
from .variants import VariantRequest, VariantResponse, generate_variants

app = FastAPI(
    title=settings.app_name,
    version="0.3.0",
    description="Internal AI service for CyberCity: variant drafts, Cyber Buddy and tips.",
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
        "features": ["scenario-variants", "buddy", "tips", "scenario-generation", "chat"],
        "provider": llm.provider_name(),
        "model": settings.provider_model(),
        "aiConfigured": bool(settings.provider_key()),
        "prompts": [load_prompt(name)[0] for name in ("variants", "chat", "tip")],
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


@app.post("/v1/scenarios/variants", response_model=VariantResponse, dependencies=internal_only)
async def scenario_variants_endpoint(request: VariantRequest) -> VariantResponse:
    """New variant drafts for one CyberCity scenario (validated and safety-checked)."""

    return await generate_variants(request)


@app.post("/v1/buddy", response_model=BuddyResponse, dependencies=internal_only)
async def buddy_endpoint(request: BuddyRequest) -> BuddyResponse:
    """Cyber Buddy reply; never reveals the answer while an attack is open."""

    return await buddy_reply(request)


@app.post("/v1/tips", response_model=TipResponse, dependencies=internal_only)
async def tip_endpoint(request: TipRequest) -> TipResponse:
    """One short debrief tip for an attack type and outcome."""

    return await debrief_tip(request)
