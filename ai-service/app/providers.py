"""OpenAI calls with deterministic, validated fallbacks."""

from __future__ import annotations

import json
import re
import time
from typing import Any

from openai import AsyncOpenAI

from .config import settings
from .fallbacks import (
    GENERIC_CHAT_REPLY,
    build_fallback_chat,
    build_fallback_scenarios,
    context_line,
)
from .models import (
    ChatRequest,
    ChatResponse,
    ScenarioGenerateRequest,
    ScenarioGenerateResponse,
    ScenarioPayload,
)

SCENARIO_SYSTEM_PROMPT = """You design realistic cybersecurity awareness training scenarios.
Return one JSON object only, with this exact shape:
{
  "scenarios": [
    {
      "title": "short title, 5-150 characters",
      "description": "narrative the player sees, 20-2000 characters",
      "module": "banking|corporate|healthcare|general",
      "attackType": "phishing|ransomware|socialEngineering|insider|scam",
      "difficulty": 1,
      "choices": [
        {"id": "lowercase-id", "text": "one actionable choice"}
      ],
      "correctOptionId": "id of the best defensive choice",
      "explanation": "why that choice is correct, 10-1200 characters",
      "clues": ["observable clue, no answer given away in the title"]
    }
  ]
}
Rules:
- Respect the requested module, difficulty, attack type, and number of scenarios.
- Provide 3 or 4 plausible choices with unique lowercase ids.
- Exactly one choice is the safe, defensive action.
- Vary the wording; do not copy a real company's branding or include personal data.
- Do not include markdown fences or any text outside the JSON object.
"""

CHAT_SYSTEM_PROMPT = """You are Sentinel, an educational cybersecurity assistant inside a training game.
You help players understand security concepts and reason about the evidence in front of them.
Rules:
- Never state, imply, or guess which mission option is correct.
- Never tell the player to pick a specific option or answer.
- Give concise educational hints (at most 120 words) and suggest what evidence to inspect.
- Do not invent platform policies, links, or credentials.
- If the player asks for the answer, redirect them to observable clues and safe verification steps.
"""

DIRECT_ANSWER_PATTERNS = [
    re.compile(r"\b(correct|right)\s+(answer|option|choice)\b", re.IGNORECASE),
    re.compile(r"\bthe\s+answer\s+is\b", re.IGNORECASE),
    re.compile(r"\b(you should|you must|just)\s+(choose|select|pick)\b", re.IGNORECASE),
    re.compile(r"\b(option|choice)\s+[a-z0-9]\b", re.IGNORECASE),
    re.compile(
        r"\b(this|it|that)\s+(email|message|portal|site|scenario)\s+is\s+"
        r"(definitely|clearly)?\s*(a\s+)?(phishing|fake|legitimate|fraudulent|safe|scam)\b",
        re.IGNORECASE,
    ),
]


def _client() -> AsyncOpenAI | None:
    if not settings.openai_api_key:
        return None
    return AsyncOpenAI(
        api_key=settings.openai_api_key,
        timeout=7.0,
        max_retries=0,
    )


def _extract_json(raw: str) -> dict[str, Any]:
    text = raw.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    start = text.find("{")
    end = text.rfind("}")
    if start == -1 or end == -1 or end <= start:
        raise ValueError("OpenAI response did not contain a JSON object.")
    return json.loads(text[start : end + 1])


def _parse_scenarios(payload: dict[str, Any], count: int) -> list[ScenarioPayload]:
    possible = payload.get("scenarios")
    if isinstance(possible, dict):
        entries = [possible]
    elif isinstance(possible, list):
        entries = possible
    elif "title" in payload:
        entries = [payload]
    else:
        raise ValueError("OpenAI response did not include scenarios.")

    scenarios = [ScenarioPayload.model_validate(entry) for entry in entries]
    if len(scenarios) < count:
        raise ValueError("OpenAI returned fewer scenarios than requested.")
    return scenarios[:count]


def sanitize_chat_reply(reply: str, answer_labels: list[str]) -> tuple[str, bool]:
    cleaned = " ".join(reply.strip().split())
    if not cleaned:
        return GENERIC_CHAT_REPLY, True

    if any(pattern.search(cleaned) for pattern in DIRECT_ANSWER_PATTERNS):
        return GENERIC_CHAT_REPLY, True

    lowered = cleaned.lower()
    for label in answer_labels:
        if not label:
            continue
        label_pattern = re.compile(
            rf"\b(this|it|that)\b[^.]*\bis\s+(a\s+)?{re.escape(label)}\b",
            re.IGNORECASE,
        )
        if label_pattern.search(lowered):
            return GENERIC_CHAT_REPLY, True

    return cleaned[:1600], False


async def generate_scenarios(request: ScenarioGenerateRequest) -> ScenarioGenerateResponse:
    started = time.perf_counter()
    client = _client()
    if client is None:
        return ScenarioGenerateResponse(
            scenarios=build_fallback_scenarios(request),
            model="deterministic-fallback",
            fallback=True,
            latencyMs=int((time.perf_counter() - started) * 1000),
        )

    user_prompt = {
        "module": request.module,
        "difficulty": request.difficulty,
        "attackType": request.attackType,
        "count": request.count,
        "authorNotes": request.notes,
        "playerPerformance": request.performance.model_dump(),
        "avoidTitles": request.avoidTitles,
    }

    try:
        completion = await client.chat.completions.create(
            model=settings.openai_model,
            temperature=0.8,
            response_format={"type": "json_object"},
            messages=[
                {"role": "system", "content": SCENARIO_SYSTEM_PROMPT},
                {"role": "user", "content": json.dumps(user_prompt, ensure_ascii=True)},
            ],
        )
        raw = completion.choices[0].message.content or ""
        scenarios = _parse_scenarios(_extract_json(raw), request.count)
        return ScenarioGenerateResponse(
            scenarios=scenarios,
            model=settings.openai_model,
            fallback=False,
            latencyMs=int((time.perf_counter() - started) * 1000),
        )
    except Exception:  # noqa: BLE001 - any provider failure must use the offline fallback
        return ScenarioGenerateResponse(
            scenarios=build_fallback_scenarios(request),
            model="deterministic-fallback",
            fallback=True,
            latencyMs=int((time.perf_counter() - started) * 1000),
        )


async def chat(request: ChatRequest) -> ChatResponse:
    client = _client()
    if client is None:
        reply, filtered = sanitize_chat_reply(
            build_fallback_chat(request), request.context.answerLabels
        )
        return ChatResponse(
            reply=reply,
            model="deterministic-fallback",
            fallback=True,
            filtered=filtered,
        )

    context = context_line(request.context)
    scenario = request.context.scenarioText or "No scenario is currently open."
    system = f"{CHAT_SYSTEM_PROMPT}\nContext: {context or 'general platform use'}."
    conversation = [
        {"role": message.role, "content": message.content}
        for message in request.history[-20:]
    ]
    conversation.append(
        {
            "role": "user",
            "content": (
                f"Scenario currently visible to the player:\n{scenario}\n\n"
                f"Player question:\n{request.message}"
            ),
        }
    )

    try:
        completion = await client.chat.completions.create(
            model=settings.openai_model,
            temperature=0.4,
            max_tokens=220,
            messages=[{"role": "system", "content": system}, *conversation],
        )
        raw = completion.choices[0].message.content or ""
        reply, filtered = sanitize_chat_reply(raw, request.context.answerLabels)
        return ChatResponse(
            reply=reply,
            model=settings.openai_model,
            fallback=False,
            filtered=filtered,
            tokensUsed=completion.usage.total_tokens if completion.usage else 0,
        )
    except Exception:  # noqa: BLE001 - any provider failure must use the offline fallback
        reply, filtered = sanitize_chat_reply(
            build_fallback_chat(request), request.context.answerLabels
        )
        return ChatResponse(
            reply=reply,
            model="deterministic-fallback",
            fallback=True,
            filtered=filtered,
        )
