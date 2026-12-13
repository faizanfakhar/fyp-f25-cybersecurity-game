from fastapi.testclient import TestClient

from app.config import settings
from app.main import app
from app.providers import sanitize_chat_reply

client = TestClient(app)


def scenario_payload() -> dict:
    return {
        "title": "Suspicious Invoice Email",
        "description": "An unexpected invoice asks the recipient to confirm banking details urgently.",
        "module": "banking",
        "attackType": "phishing",
        "difficulty": 2,
        "choices": [
            {"id": "verify", "text": "Verify the invoice through a known contact."},
            {"id": "pay", "text": "Pay immediately using the link in the email."},
        ],
        "correctOptionId": "verify",
        "explanation": "Independent verification prevents invoice fraud.",
        "clues": ["The sender domain is unfamiliar."],
    }


def test_generate_uses_validated_fallback(monkeypatch) -> None:
    monkeypatch.setattr(settings, "openai_api_key", None)

    response = client.post(
        "/v1/scenarios/generate",
        json={"module": "banking", "difficulty": 3, "attackType": "phishing", "count": 2},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["fallback"] is True
    assert len(body["scenarios"]) == 2
    assert all(item["module"] == "banking" for item in body["scenarios"])
    assert all(item["difficulty"] == 3 for item in body["scenarios"])


def test_validate_rejects_bad_correct_option() -> None:
    payload = scenario_payload()
    payload["correctOptionId"] = "missing"

    response = client.post("/v1/scenarios/validate", json=payload)

    assert response.status_code == 422


def test_validate_accepts_reviewable_scenario() -> None:
    response = client.post("/v1/scenarios/validate", json=scenario_payload())

    assert response.status_code == 200
    assert response.json()["valid"] is True


def test_chat_returns_educational_fallback(monkeypatch) -> None:
    monkeypatch.setattr(settings, "openai_api_key", None)

    response = client.post(
        "/v1/chat",
        json={
            "message": "How do I inspect a suspicious link?",
            "context": {"module": "banking", "missionTitle": "Phishing Detection"},
        },
    )

    assert response.status_code == 200
    body = response.json()
    assert body["fallback"] is True
    assert "domain" in body["reply"].lower() or "link" in body["reply"].lower()


def test_chat_filter_removes_direct_answer() -> None:
    reply, filtered = sanitize_chat_reply(
        "The correct answer is to choose the second option.",
        ["phishing", "legitimate"],
    )

    assert filtered is True
    assert "correct answer" not in reply.lower()


def test_internal_key_is_enforced(monkeypatch) -> None:
    monkeypatch.setattr(settings, "openai_api_key", None)
    monkeypatch.setattr(settings, "internal_api_key", "test-secret")

    denied = client.post(
        "/v1/scenarios/generate",
        json={"module": "general", "count": 1},
    )
    allowed = client.post(
        "/v1/scenarios/generate",
        json={"module": "general", "count": 1},
        headers={"X-Internal-Key": "test-secret"},
    )

    assert denied.status_code == 401
    assert allowed.status_code == 200
