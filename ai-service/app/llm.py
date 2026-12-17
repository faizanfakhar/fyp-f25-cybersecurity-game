"""One place that talks to the language model.

Groq and OpenAI are both reached through the OpenAI SDK (Groq exposes an
OpenAI-compatible endpoint). Every call goes through a per-minute limiter
and retries 429 / transient errors with exponential backoff; when the
provider stays unavailable the caller gets ``ProviderUnavailable`` and
uses its fallback.
"""

from __future__ import annotations

import asyncio
import random
import time
from collections import deque
from dataclasses import dataclass

import openai
from openai import AsyncOpenAI

from .config import settings


class ProviderUnavailable(Exception):
    """No provider configured, or it kept failing after retries."""


@dataclass
class Completion:
    text: str
    model: str
    tokens: int


class RateLimiter:
    """Sliding one-minute window shared by every call in this process."""

    def __init__(self, per_minute: int, clock=time.monotonic) -> None:
        self.per_minute = max(1, per_minute)
        self.clock = clock
        self.calls: deque[float] = deque()

    def wait_time(self) -> float:
        now = self.clock()
        while self.calls and now - self.calls[0] >= 60:
            self.calls.popleft()
        if len(self.calls) < self.per_minute:
            return 0.0
        return 60 - (now - self.calls[0])

    def record(self) -> None:
        self.calls.append(self.clock())


limiter = RateLimiter(settings.ai_requests_per_minute)

# Swapped out in tests so backoff does not slow the suite.
sleep = asyncio.sleep

# The longest the limiter may make a caller wait before giving up.
MAX_LIMITER_WAIT_SEC = 20.0


def get_client() -> AsyncOpenAI | None:
    key = settings.provider_key()
    if not key:
        return None
    return AsyncOpenAI(
        api_key=key,
        base_url=settings.provider_base_url(),
        timeout=settings.ai_timeout_sec,
        max_retries=0,  # retries are ours, so 429 backoff is visible and testable
    )


def provider_name() -> str:
    return settings.ai_provider if settings.provider_key() else "none"


def backoff_delay(attempt: int, retry_after: float | None = None) -> float:
    """Seconds to wait before retry ``attempt`` (0-based)."""
    if retry_after is not None and retry_after > 0:
        return min(retry_after, 30.0)
    base = settings.ai_backoff_base_sec * (2**attempt)
    return min(base + random.uniform(0, base / 4), 30.0)


def _retry_after(error: openai.APIStatusError) -> float | None:
    try:
        value = error.response.headers.get("retry-after")
        return float(value) if value is not None else None
    except (AttributeError, TypeError, ValueError):
        return None


REASONING_HEADROOM = 600


def is_reasoning_model(model: str) -> bool:
    """Groq's gpt-oss models reason before answering."""
    return model.startswith("openai/gpt-oss")


async def complete(
    messages: list[dict[str, str]],
    *,
    temperature: float = 0.7,
    max_tokens: int = 800,
    json_mode: bool = False,
) -> Completion:
    client = get_client()
    if client is None:
        raise ProviderUnavailable("No AI provider is configured.")

    model = settings.provider_model()
    extra: dict = {"response_format": {"type": "json_object"}} if json_mode else {}
    if is_reasoning_model(model):
        # Reasoning tokens count against max_tokens: think briefly, and leave
        # room so the visible answer is never cut off (callers cap its length).
        extra["extra_body"] = {"reasoning_effort": "low"}
        max_tokens += REASONING_HEADROOM
    attempts = settings.ai_max_retries + 1
    last_error: Exception | None = None

    for attempt in range(attempts):
        wait = limiter.wait_time()
        if wait > MAX_LIMITER_WAIT_SEC:
            raise ProviderUnavailable("Per-minute AI limit reached.")
        if wait > 0:
            await sleep(wait)
        limiter.record()
        try:
            result = await client.chat.completions.create(
                model=model,
                messages=messages,
                temperature=temperature,
                max_tokens=max_tokens,
                **extra,
            )
            text = (result.choices[0].message.content or "").strip()
            tokens = result.usage.total_tokens if result.usage else 0
            return Completion(text=text, model=model, tokens=tokens)
        except openai.RateLimitError as error:  # HTTP 429
            last_error = error
            delay = backoff_delay(attempt, _retry_after(error))
        except (openai.APIConnectionError, openai.APITimeoutError, openai.InternalServerError) as error:
            last_error = error
            delay = backoff_delay(attempt)
        except openai.APIError as error:  # 4xx other than 429: retrying won't help
            raise ProviderUnavailable(f"Provider rejected the request: {type(error).__name__}") from error
        if attempt < attempts - 1:
            await sleep(delay)

    raise ProviderUnavailable(f"Provider kept failing: {type(last_error).__name__}") from last_error
