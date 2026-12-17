"""Tests never use the developer's real provider settings or key.

ai-service/.env may hold a real GROQ_API_KEY for local play; every test
starts with no provider. Tests that need one use the `provider` fixture
in test_phase8.py, which installs a scripted fake client.
"""

import pytest

from app.config import settings


@pytest.fixture(autouse=True)
def _offline_settings(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "ai_provider", "none")
    for key in ("ai_api_key", "groq_api_key", "openai_api_key", "ai_base_url", "ai_model"):
        monkeypatch.setattr(settings, key, None)
