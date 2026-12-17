"""Phase 8: provider config, limiter, 429 backoff, variants pipeline,
safety check, Cyber Buddy and debrief tips. The provider is always mocked."""

from __future__ import annotations

import json
from types import SimpleNamespace

import httpx
import openai
import pytest
from fastapi.testclient import TestClient

from app import llm
from app.buddy import BuddyContext, BuddyRequest, TipRequest, buddy_reply, debrief_tip, fixed_tip
from app.config import Settings, settings
from app.main import app
from app.safety import is_safe, safety_issues
from app.variants import VariantRequest, generate_variants, variant_issues

client = TestClient(app)


# ── Fake provider ────────────────────────────────────────────


def _request() -> httpx.Request:
    return httpx.Request("POST", "https://api.example.test/v1/chat/completions")


def rate_limited(retry_after: str | None = None) -> openai.RateLimitError:
    headers = {"retry-after": retry_after} if retry_after else {}
    return openai.RateLimitError(
        "rate limited", response=httpx.Response(429, headers=headers, request=_request()), body=None
    )


def bad_request() -> openai.BadRequestError:
    return openai.BadRequestError("bad", response=httpx.Response(400, request=_request()), body=None)


def reply(text: str, tokens: int = 42):
    return SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(content=text))],
        usage=SimpleNamespace(total_tokens=tokens),
    )


class FakeClient:
    """Plays back a script of replies / exceptions, recording each call."""

    def __init__(self, script):
        self.script = list(script)
        self.calls: list[dict] = []
        self.chat = SimpleNamespace(completions=SimpleNamespace(create=self.create))

    async def create(self, **kwargs):
        self.calls.append(kwargs)
        item = self.script.pop(0)
        if isinstance(item, Exception):
            raise item
        return reply(item) if isinstance(item, str) else item


@pytest.fixture
def provider(monkeypatch):
    """Configure Groq with a fake key and install a scripted client."""
    monkeypatch.setattr(settings, "ai_provider", "groq")
    monkeypatch.setattr(settings, "ai_api_key", "test-key")
    monkeypatch.setattr(settings, "ai_model", "test-model")
    sleeps: list[float] = []

    async def fake_sleep(seconds: float) -> None:
        sleeps.append(seconds)

    monkeypatch.setattr(llm, "sleep", fake_sleep)
    monkeypatch.setattr(llm, "limiter", llm.RateLimiter(1000))

    def install(*script):
        fake = FakeClient(script)
        monkeypatch.setattr(llm, "get_client", lambda: fake)
        fake.sleeps = sleeps
        return fake

    return install


@pytest.fixture
def no_provider(monkeypatch):
    monkeypatch.setattr(settings, "ai_provider", "none")


# ── Config ───────────────────────────────────────────────────


def test_groq_is_the_default_provider_through_its_openai_compatible_endpoint() -> None:
    config = Settings(_env_file=None, groq_api_key="gsk_test")
    assert config.ai_provider == "groq"
    assert config.provider_key() == "gsk_test"
    assert config.provider_base_url() == "https://api.groq.com/openai/v1"
    assert config.provider_model()  # a default, overridable by AI_MODEL


def test_model_base_url_and_key_come_from_the_environment() -> None:
    config = Settings(
        _env_file=None,
        ai_provider="openai",
        ai_api_key="sk_x",
        ai_base_url="https://proxy.test/v1",
        ai_model="custom-model",
    )
    assert config.provider_key() == "sk_x"
    assert config.provider_base_url() == "https://proxy.test/v1"
    assert config.provider_model() == "custom-model"


def test_provider_none_never_uses_a_key() -> None:
    config = Settings(_env_file=None, ai_provider="none", ai_api_key="sk_x")
    assert config.provider_key() is None


def test_no_key_means_no_client(monkeypatch) -> None:
    monkeypatch.setattr(settings, "ai_provider", "groq")
    monkeypatch.setattr(settings, "ai_api_key", None)
    monkeypatch.setattr(settings, "groq_api_key", None)
    assert llm.get_client() is None
    assert llm.provider_name() == "none"


# ── Limiter and backoff ──────────────────────────────────────


def test_limiter_allows_n_calls_per_minute_then_waits() -> None:
    now = [100.0]
    limiter = llm.RateLimiter(2, clock=lambda: now[0])
    assert limiter.wait_time() == 0
    limiter.record()
    limiter.record()
    assert limiter.wait_time() == pytest.approx(60)
    now[0] += 45
    assert limiter.wait_time() == pytest.approx(15)
    now[0] += 15
    assert limiter.wait_time() == 0


@pytest.mark.asyncio
async def test_429_is_retried_with_backoff_then_succeeds(provider) -> None:
    fake = provider(rate_limited(), rate_limited("3"), "hello")
    result = await llm.complete([{"role": "user", "content": "hi"}])
    assert result.text == "hello"
    assert len(fake.calls) == 3
    assert len(fake.sleeps) == 2
    assert fake.sleeps[1] == 3  # honours Retry-After
    assert fake.sleeps[0] >= settings.ai_backoff_base_sec


@pytest.mark.asyncio
async def test_persistent_429_gives_up_as_unavailable(provider, monkeypatch) -> None:
    monkeypatch.setattr(settings, "ai_max_retries", 2)
    fake = provider(rate_limited(), rate_limited(), rate_limited())
    with pytest.raises(llm.ProviderUnavailable):
        await llm.complete([{"role": "user", "content": "hi"}])
    assert len(fake.calls) == 3


@pytest.mark.asyncio
async def test_a_rejected_request_is_not_retried(provider) -> None:
    fake = provider(bad_request(), "never used")
    with pytest.raises(llm.ProviderUnavailable):
        await llm.complete([{"role": "user", "content": "hi"}])
    assert len(fake.calls) == 1


@pytest.mark.asyncio
async def test_limiter_full_for_too_long_fails_fast(provider, monkeypatch) -> None:
    provider("unused")
    full = llm.RateLimiter(1)
    full.record()
    monkeypatch.setattr(llm, "limiter", full)
    with pytest.raises(llm.ProviderUnavailable):
        await llm.complete([{"role": "user", "content": "hi"}])


# ── Variants ─────────────────────────────────────────────────

EXAMPLES = [
    {
        "fromName": "Sutlej Bank Security",
        "from": "security@sutlejbank-verify.com",
        "link": "Verify here: http://sutlejbank-secure-verify.xyz/login",
        "log": "11:02|WARNING|185.220.101.42|s.admin|3 failed logins",
    },
    {
        "fromName": "HR Department",
        "from": "hr@company-jobs-pk.net",
        "link": "Confirm your slot: http://jobs-confirm-now.online/apply",
        "log": "11:24|CRITICAL|10.0.5.24|j.ahmad|hidden script started",
    },
    {
        "fromName": "CyberCity Mail Centre",
        "from": "notices@cybercity-mailcentre.help",
        "link": "Reschedule: http://cc-mail-redelivery.top/track",
        "log": "11:38|CRITICAL|10.0.5.24|j.ahmad|files renamed",
    },
]


def variant_request(count: int = 3) -> VariantRequest:
    return VariantRequest(
        scenarioId="mail-phishing-inbox",
        title="Spot the hook",
        location="mail",
        attackType="phishing",
        difficulty=2,
        story="You check your inbox on a Mail Centre terminal.",
        slots=[{"name": key, "examples": [ex[key] for ex in EXAMPLES]} for key in EXAMPLES[0]],
        count=count,
    )


def good(n: int) -> dict:
    return {
        "fromName": f"Chenab Couriers {n}",
        "from": f"desk{n}@chenab-couriers-help.net",
        "link": f"Track: http://chenab-track-{n}.top/parcel",
        "log": f"09:1{n}|WARNING|10.0.0.{n}|a.khan|odd login",
    }


def as_reply(items: list[dict]) -> str:
    return json.dumps({"variants": items})


@pytest.mark.asyncio
async def test_valid_output_returns_variants_with_provenance(provider) -> None:
    provider(as_reply([good(1), good(2), good(3)]))
    result = await generate_variants(variant_request())
    assert [v.vars["fromName"] for v in result.variants] == [
        "Chenab Couriers 1",
        "Chenab Couriers 2",
        "Chenab Couriers 3",
    ]
    assert result.fallback is False
    assert result.provider == "groq"
    assert result.model == "test-model"
    assert result.promptVersion == "variants.v1"
    assert result.dropped == []


@pytest.mark.asyncio
async def test_prompt_carries_slots_and_examples_and_asks_for_json(provider) -> None:
    fake = provider(as_reply([good(1)]))
    await generate_variants(variant_request(count=1))
    call = fake.calls[0]
    assert call["response_format"] == {"type": "json_object"}
    user = call["messages"][1]["content"]
    assert "sutlejbank-verify.com" in user
    assert '"count": 1' in user
    assert "difficulty 2 of 3" in call["messages"][0]["content"]


@pytest.mark.asyncio
async def test_invalid_items_are_retried_once_with_the_reasons(provider) -> None:
    missing = good(2)
    del missing["link"]
    fake = provider(as_reply([good(1), missing, good(3)]), as_reply([good(4)]))
    result = await generate_variants(variant_request())
    assert len(result.variants) == 3
    assert len(fake.calls) == 2
    assert "missing slots: link" in fake.calls[1]["messages"][1]["content"]
    assert '"count": 1' in fake.calls[1]["messages"][1]["content"]
    assert result.dropped == []


@pytest.mark.asyncio
async def test_items_still_invalid_after_the_retry_are_dropped(provider) -> None:
    broken = good(2) | {"log": "no separators here"}
    fake = provider(as_reply([good(1), broken]), as_reply([broken]))
    result = await generate_variants(variant_request(count=2))
    assert len(result.variants) == 1
    assert len(fake.calls) == 2
    assert result.dropped[0].reasons == ["log: must keep the format with 4 '|' separators"]


@pytest.mark.asyncio
async def test_unreadable_reply_is_retried_then_dropped(provider) -> None:
    provider("Sure! Here are some ideas...", "still not json")
    result = await generate_variants(variant_request(count=2))
    assert result.variants == []
    assert result.fallback is False
    assert "unreadable reply" in result.dropped[0].reasons[0]


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("field", "value", "reason"),
    [
        ("fromName", "HBL Fraud Desk", "real brand"),
        ("fromName", "JazzCash Support", "real brand"),
        ("fromName", "Babar Azam", "real person"),
        ("link", "Run: powershell -enc AAAA http://x.top", "operational"),
        ("link", "Open http://x.top and paste ```rm -rf /```", "operational"),
        ("fromName", "Ali, CNIC 35202-1234567-1", "CNIC"),
        ("fromName", "Call 0321 4567890 now", "mobile number"),
    ],
)
async def test_unsafe_outputs_are_dropped(provider, field, value, reason) -> None:
    unsafe = good(1) | {field: value}
    provider(as_reply([unsafe]), as_reply([unsafe]))
    result = await generate_variants(variant_request(count=1))
    assert result.variants == []
    assert any(reason in r for r in result.dropped[0].reasons)


@pytest.mark.asyncio
async def test_copies_of_existing_variants_are_dropped(provider) -> None:
    provider(as_reply([EXAMPLES[0]]), as_reply([EXAMPLES[1]]))
    result = await generate_variants(variant_request(count=1))
    assert result.variants == []
    assert result.dropped[0].reasons == ["copies an existing variant"]


@pytest.mark.asyncio
async def test_provider_unavailable_returns_no_variants_and_says_why(no_provider) -> None:
    result = await generate_variants(variant_request())
    assert result.variants == []
    assert result.fallback is True
    assert result.provider == "none"
    assert "No AI provider" in result.error


@pytest.mark.asyncio
async def test_429_during_generation_backs_off_and_still_delivers(provider) -> None:
    fake = provider(rate_limited(), as_reply([good(1), good(2), good(3)]))
    result = await generate_variants(variant_request())
    assert len(result.variants) == 3
    assert len(fake.sleeps) == 1


def test_variants_endpoint_validates_requests(no_provider) -> None:
    bad = client.post("/v1/scenarios/variants", json={"scenarioId": "x", "slots": []})
    assert bad.status_code == 422
    ok = client.post("/v1/scenarios/variants", json=variant_request(count=2).model_dump())
    assert ok.status_code == 200
    assert ok.json()["fallback"] is True


def test_variant_issues_spot_extra_slots_and_long_values() -> None:
    request = variant_request()
    issues = variant_issues(good(1) | {"extra": "x", "fromName": "x" * 201}, request)
    assert "unknown slots: extra" in issues
    assert "fromName: longer than 200 characters" in issues
    assert variant_issues(good(1) | {"link": "no address"}, request) == [
        "link: must be a web address like the examples"
    ]
    assert variant_issues("nope", request) == ["is not an object of slot values"]


# ── Safety ───────────────────────────────────────────────────


def test_the_games_own_fictional_style_passes_the_safety_check() -> None:
    for text in [
        "Sutlej Bank Security <security@sutlejbank-verify.com>",
        "Account no. 0000-1234-5678 at Kohsar Bank",
        "Call 0300-0000000 to confirm the follow-ups",
        "Ravi Couriers: pay the Rs 250 redelivery fee",
        "Visit any branch during working hours.",
    ]:
        assert is_safe(text), (text, safety_issues(text))


# ── Cyber Buddy and tips ─────────────────────────────────────


@pytest.mark.asyncio
async def test_buddy_answers_with_context_and_provenance(provider) -> None:
    fake = provider("Check the sender's real domain and never share a code.")
    result = await buddy_reply(
        BuddyRequest(
            message="How do I spot a fake bank text?",
            context=BuddyContext(location="street", attackType="smishing", encounterOpen=True),
        )
    )
    assert result.reply.startswith("Check the sender")
    assert result.fallback is False
    assert result.promptVersion == "chat.v1"
    system = fake.calls[0]["messages"][0]["content"]
    assert "street" in system
    assert "do not reveal the answer" in system


@pytest.mark.asyncio
async def test_buddy_never_gives_the_answer_while_an_attack_is_open(provider) -> None:
    provider("This message is a scam, so the correct answer is to delete it.")
    result = await buddy_reply(
        BuddyRequest(
            message="Which one is right?",
            context=BuddyContext(attackType="smishing", encounterOpen=True, answerLabels=["scam"]),
        )
    )
    assert result.filtered is True
    assert "correct answer" not in result.reply


@pytest.mark.asyncio
async def test_buddy_replaces_unsafe_replies_with_a_fixed_tip(provider) -> None:
    provider("Use HBL's app to check.")
    result = await buddy_reply(BuddyRequest(message="hi", context=BuddyContext(attackType="vishing")))
    assert result.reply == fixed_tip("vishing")
    assert result.filtered is True


@pytest.mark.asyncio
async def test_buddy_falls_back_to_fixed_tips_without_a_provider(no_provider) -> None:
    result = await buddy_reply(BuddyRequest(message="help", context=BuddyContext(attackType="qr")))
    assert result.fallback is True
    assert result.reply == fixed_tip("qr")


@pytest.mark.asyncio
async def test_tip_is_short_and_checked(provider) -> None:
    provider('"Next time, call back on the number on your card."')
    result = await debrief_tip(TipRequest(attackType="vishing", outcome="breach", successBand="low"))
    assert result.tip == "Next time, call back on the number on your card."
    assert result.fallback is False


@pytest.mark.asyncio
async def test_tip_falls_back_when_too_long_or_unsafe(provider) -> None:
    provider("x" * 400)
    long_tip = await debrief_tip(TipRequest(attackType="wifi", outcome="blocked"))
    assert long_tip.fallback is True and long_tip.tip == fixed_tip("wifi")
    provider("Ask Easypaisa support.")
    unsafe = await debrief_tip(TipRequest(attackType="wifi", outcome="blocked"))
    assert unsafe.tip == fixed_tip("wifi")


def test_every_city_attack_type_has_a_fixed_tip() -> None:
    types = [
        "phishing", "smishing", "vishing", "skimming", "qr", "wifi", "malware", "password",
        "mfa-fatigue", "social-engineering", "bec", "deepfake", "brute-force", "physical",
        "privacy", "ransomware", "iot", "ics", "coordinated", "insider",
    ]
    for attack in types:
        assert fixed_tip(attack) != fixed_tip("unknown"), attack


def test_buddy_and_tip_endpoints(no_provider) -> None:
    buddy = client.post("/v1/buddy", json={"message": "What is MFA fatigue?", "context": {"attackType": "mfa-fatigue"}})
    assert buddy.status_code == 200 and buddy.json()["fallback"] is True
    tip = client.post("/v1/tips", json={"attackType": "bec", "outcome": "blocked"})
    assert tip.status_code == 200 and tip.json()["tip"] == fixed_tip("bec")
    assert client.post("/v1/tips", json={"attackType": "bec", "outcome": "maybe"}).status_code == 422


def test_reasoning_models_get_low_effort_and_token_headroom() -> None:
    assert llm.is_reasoning_model("openai/gpt-oss-120b")
    assert not llm.is_reasoning_model("llama-3.1-8b-instant")
    assert Settings(_env_file=None, groq_api_key="gsk_test").provider_model() == "openai/gpt-oss-120b"


def test_column_shaped_replies_are_split_into_variants() -> None:
    from app.variants import _extract_items

    raw = '{"variants": [{"a": ["1", "2", "3"], "b": ["x", "y", "z"]}]}'
    assert _extract_items(raw) == [{"a": "1", "b": "x"}, {"a": "2", "b": "y"}, {"a": "3", "b": "z"}]
    # Uneven columns are left for validation to reject.
    assert _extract_items('{"variants": [{"a": ["1"], "b": ["x", "y"]}]}') == [{"a": ["1"], "b": ["x", "y"]}]


def test_a_log_line_may_name_a_tool_but_not_show_a_command() -> None:
    from app.safety import is_safe

    assert is_safe("11:24:55|critical|10.0.5.24|j.ahmad|docs.exe started a hidden PowerShell script")
    assert not is_safe("Run powershell -enc SQBFAFgA to update")
    assert not is_safe("cmd.exe /c del backups")
