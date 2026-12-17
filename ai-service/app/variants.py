"""Scenario variant generation (GAME_PLAN §10, Phase 8).

A CyberCity scenario fixes its story, defence and answers; a variant only
fills the scenario's ``{{slot}}`` placeholders. The model is given the
slots and the existing variants as examples and asked for new ones.

Pipeline per request:
  prompt → parse JSON → validate each item (exact slots, lengths, formats)
  → safety check → retry the failed items once with the reasons → drop
  whatever still fails.

Nothing here runs during play: the Express API calls it when an admin asks
for drafts, and players only ever see variants an admin approved.
"""

from __future__ import annotations

import json
import re
import time
from typing import Any

from pydantic import BaseModel, Field, field_validator, model_validator

from . import llm
from .prompts import load_prompt
from .safety import safety_issues

SLOT = r"^[a-zA-Z][a-zA-Z0-9_]{0,39}$"
MAX_VALUE = 200


class VariantSlot(BaseModel):
    name: str = Field(pattern=SLOT)
    examples: list[str] = Field(min_length=1, max_length=6)


class VariantRequest(BaseModel):
    scenarioId: str = Field(min_length=1, max_length=60)
    title: str = Field(min_length=1, max_length=150)
    location: str = Field(min_length=1, max_length=30)
    attackType: str = Field(min_length=1, max_length=40)
    difficulty: int = Field(default=2, ge=1, le=3)
    story: str = Field(default="", max_length=800)
    hint: str = Field(default="", max_length=300)
    slots: list[VariantSlot] = Field(min_length=1, max_length=40)
    count: int = Field(default=3, ge=1, le=5)
    notes: str | None = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def unique_slots(self) -> VariantRequest:
        names = [slot.name for slot in self.slots]
        if len(names) != len(set(names)):
            raise ValueError("slot names must be unique")
        return self


class GeneratedVariant(BaseModel):
    vars: dict[str, str]


class DroppedVariant(BaseModel):
    index: int
    reasons: list[str]


class VariantResponse(BaseModel):
    variants: list[GeneratedVariant]
    dropped: list[DroppedVariant] = Field(default_factory=list)
    provider: str
    model: str
    promptVersion: str
    fallback: bool
    error: str | None = None
    latencyMs: int = 0

    @field_validator("variants")
    @classmethod
    def limit(cls, value: list[GeneratedVariant]) -> list[GeneratedVariant]:
        return value[:5]


# ── Validation ───────────────────────────────────────────────


def _pipe_count(examples: list[str]) -> int | None:
    """The shared number of '|' in a slot's examples, if they share one."""
    counts = {value.count("|") for value in examples}
    return counts.pop() if len(counts) == 1 and 0 not in counts else None


def _looks_like_url(value: str) -> bool:
    return bool(re.match(r"^\s*(https?://|www\.)", value, re.IGNORECASE)) or "http" in value


def variant_issues(item: Any, request: VariantRequest) -> list[str]:
    """Reasons one generated item is not a usable variant."""
    if not isinstance(item, dict):
        return ["is not an object of slot values"]
    issues: list[str] = []
    expected = {slot.name for slot in request.slots}
    got = set(item)
    if missing := sorted(expected - got):
        issues.append(f"missing slots: {', '.join(missing)}")
    if extra := sorted(got - expected):
        issues.append(f"unknown slots: {', '.join(extra)}")

    for slot in request.slots:
        value = item.get(slot.name)
        if slot.name not in item:
            continue
        if not isinstance(value, str) or not value.strip():
            issues.append(f"{slot.name}: must be non-empty text")
            continue
        if len(value) > MAX_VALUE:
            issues.append(f"{slot.name}: longer than {MAX_VALUE} characters")
        if "{{" in value or "}}" in value:
            issues.append(f"{slot.name}: contains a placeholder")
        pipes = _pipe_count(slot.examples)
        if pipes is not None and value.count("|") != pipes:
            issues.append(f"{slot.name}: must keep the format with {pipes} '|' separators")
        if all(_looks_like_url(e) for e in slot.examples) and not _looks_like_url(value):
            issues.append(f"{slot.name}: must be a web address like the examples")
        # Re-using an ordinary detail (a greeting, a sign-off) is fine.

    if not issues:
        whole = " \n".join(str(v) for v in item.values())
        issues.extend(safety_issues(whole))
        # A copy of an existing variant adds nothing.
        examples = [{s.name: s.examples[i] for s in request.slots if i < len(s.examples)} for i in range(6)]
        if any(item == ex for ex in examples if ex):
            issues.append("copies an existing variant")
    return issues


def _clean(item: dict[str, Any]) -> dict[str, str]:
    return {key: " ".join(str(value).split()) for key, value in item.items()}


def _extract_items(raw: str) -> list[Any]:
    text = raw.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    start, end = text.find("{"), text.rfind("}")
    if start == -1 or end <= start:
        raise ValueError("no JSON object in the reply")
    payload = json.loads(text[start : end + 1])
    items = payload.get("variants") if isinstance(payload, dict) else None
    if not isinstance(items, list):
        raise TypeError('the reply has no "variants" list')
    return [variant for item in items for variant in _unstack(item)]


def _unstack(item: Any) -> list[Any]:
    """Models sometimes answer in columns ({"slot": [v1, v2, v3], ...}) when a
    scenario has many slots. Turn such an item back into one dict per variant;
    anything else is returned as it is for validation to judge."""
    if not isinstance(item, dict) or not item:
        return [item]
    values = list(item.values())
    if not all(isinstance(v, list) and v for v in values):
        return [item]
    size = len(values[0])
    if any(len(v) != size for v in values):
        return [item]
    return [{key: column[i] for key, column in item.items()} for i in range(size)]


# ── Prompting ────────────────────────────────────────────────


def _messages(request: VariantRequest, count: int, feedback: list[str] | None = None) -> list[dict]:
    _, system = load_prompt("variants")
    system = system.replace("{difficulty}", str(request.difficulty))
    brief = {
        "scenario": request.title,
        "location": request.location,
        "attackType": request.attackType,
        "story": request.story,
        "warningSignsHint": request.hint,
        "slots": {slot.name: slot.examples for slot in request.slots},
        "count": count,
        "adminNotes": request.notes or "",
    }
    user = "Write new variants for this scenario.\n" + json.dumps(brief, ensure_ascii=False, indent=1)
    if feedback:
        user += "\n\nYour previous attempt had these problems; fix them:\n- " + "\n- ".join(feedback)
    return [{"role": "system", "content": system}, {"role": "user", "content": user}]


async def _attempt(request: VariantRequest, count: int, feedback: list[str] | None):
    result = await llm.complete(
        _messages(request, count, feedback),
        temperature=0.9,
        max_tokens=min(4000, 400 + 120 * len(request.slots) * count),
        json_mode=True,
    )
    try:
        items = _extract_items(result.text)
    except (ValueError, TypeError) as error:
        return result.model, [], [DroppedVariant(index=0, reasons=[f"unreadable reply: {error}"])] * count
    good: list[dict[str, str]] = []
    bad: list[DroppedVariant] = []
    for index, item in enumerate(items[:count]):
        issues = variant_issues(item, request)
        if issues:
            bad.append(DroppedVariant(index=index, reasons=issues))
        else:
            good.append(_clean(item))
    for index in range(len(items), count):  # the model returned too few
        bad.append(DroppedVariant(index=index, reasons=["not returned"]))
    return result.model, good, bad


def _distinct(variants: list[dict[str, str]]) -> list[dict[str, str]]:
    seen: list[dict[str, str]] = []
    for item in variants:
        if item not in seen:
            seen.append(item)
    return seen


async def generate_variants(request: VariantRequest) -> VariantResponse:
    started = time.perf_counter()
    version, _ = load_prompt("variants")
    try:
        model, good, bad = await _attempt(request, request.count, None)
        dropped = bad
        if bad:
            # One retry for the failures, told what was wrong.
            feedback = sorted({reason for item in bad for reason in item.reasons})[:10]
            model, more, still_bad = await _attempt(request, len(bad), feedback)
            good += more
            dropped = still_bad
        return VariantResponse(
            variants=[GeneratedVariant(vars=v) for v in _distinct(good)[: request.count]],
            dropped=dropped,
            provider=llm.provider_name(),
            model=model,
            promptVersion=version,
            fallback=False,
            latencyMs=int((time.perf_counter() - started) * 1000),
        )
    except llm.ProviderUnavailable as error:
        # No offline stand-in for new variants: the content-file variants keep
        # the game playable, and the admin sees why nothing was generated.
        return VariantResponse(
            variants=[],
            provider=llm.provider_name(),
            model="none",
            promptVersion=version,
            fallback=True,
            error=str(error),
            latencyMs=int((time.perf_counter() - started) * 1000),
        )
