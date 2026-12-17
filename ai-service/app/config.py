"""Runtime configuration for the CyberCity AI service.

Everything provider-specific (key, base URL, model, rate limits) comes from
the environment, because free-tier limits and model names change. See
docs/AI.md for how to switch providers.
"""

from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict

Provider = Literal["groq", "openai", "none"]

# OpenAI-compatible endpoints. Groq is used through the OpenAI SDK.
DEFAULT_BASE_URLS: dict[str, str | None] = {
    "groq": "https://api.groq.com/openai/v1",
    "openai": None,  # the SDK default
    "none": None,
}

# Starting points only: set AI_MODEL in .env when a provider renames models.
DEFAULT_MODELS: dict[str, str] = {
    "groq": "llama-3.3-70b-versatile",
    "openai": "gpt-4o-mini",
    "none": "none",
}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "CyberCity AI Service"
    environment: str = "development"

    # Provider selection. AI_API_KEY works for any provider; GROQ_API_KEY and
    # OPENAI_API_KEY are read when AI_API_KEY is empty.
    ai_provider: Provider = "groq"
    ai_api_key: str | None = None
    groq_api_key: str | None = None
    openai_api_key: str | None = None
    ai_base_url: str | None = None
    ai_model: str | None = None
    openai_model: str | None = None  # legacy name for AI_MODEL with OpenAI

    # Rate limiting and retries (Groq's free tier answers 429 when exceeded).
    ai_requests_per_minute: int = 25
    ai_max_retries: int = 3
    ai_backoff_base_sec: float = 1.0
    ai_timeout_sec: float = 20.0

    internal_api_key: str | None = None
    allowed_origins: str = "http://localhost:5173"

    def provider_key(self) -> str | None:
        if self.ai_provider == "none":
            return None
        if self.ai_api_key:
            return self.ai_api_key
        return self.groq_api_key if self.ai_provider == "groq" else self.openai_api_key

    def provider_base_url(self) -> str | None:
        return self.ai_base_url or DEFAULT_BASE_URLS[self.ai_provider]

    def provider_model(self) -> str:
        if self.ai_model:
            return self.ai_model
        if self.ai_provider == "openai" and self.openai_model:
            return self.openai_model
        return DEFAULT_MODELS[self.ai_provider]


settings = Settings()
