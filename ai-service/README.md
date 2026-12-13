# Sentinel AI Service

Internal FastAPI microservice for AI/ML features. The Express API is the only
public entry point; this service should stay private.

## Features

- **AI scenario generation** (FR-05): structured prompts, JSON validation, and a
  deterministic fallback when OpenAI is unavailable.
- **Scenario validation**: the same contract used by the Express admin pipeline.
- **AI assistant** (FR-09): educational hints with direct-answer filtering and a
  deterministic offline fallback.
- Foundation for the BKT mastery model and phishing classifier.

## Setup

```bash
cd ai-service
uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python -r requirements-dev.txt -r requirements-ml.txt
cp .env.example .env   # then fill in OPENAI_API_KEY and INTERNAL_API_KEY
```

Use the same `INTERNAL_API_KEY` value in `server/.env`; Express sends it as the
`X-Internal-Key` header.

## Run

```bash
.venv/bin/uvicorn app.main:app --reload --port 8001
```

- Health: <http://localhost:8001/health>
- OpenAPI docs: <http://localhost:8001/docs>

The service works without `OPENAI_API_KEY`: generation and chat return
deterministic fallback content and mark the response with `"fallback": true`.

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | Liveness |
| `POST` | `/v1/scenarios/generate` | Generate 1–3 reviewable scenario drafts |
| `POST` | `/v1/scenarios/validate` | Validate a manually authored scenario |
| `POST` | `/v1/chat` | Contextual educational assistant reply |

Generation input:

```json
{
  "module": "banking",
  "difficulty": 3,
  "attackType": "phishing",
  "count": 2,
  "notes": "focus on invoice fraud",
  "performance": { "missionsCompleted": 4, "averageScore": 320, "recentAccuracy": 75 }
}
```

Chat input:

```json
{
  "message": "How do I inspect this link?",
  "history": [{ "role": "user", "content": "What is phishing?" }],
  "context": {
    "module": "banking",
    "missionTitle": "Phishing Detection",
    "stage": "Inspecting an email",
    "scenarioText": "The visible email content...",
    "answerLabels": ["phishing", "legitimate"]
  }
}
```

## Test / lint

```bash
.venv/bin/python -m pytest
.venv/bin/ruff check .
```

## Dependency files

| File | Purpose |
|---|---|
| `requirements.txt` | Runtime: FastAPI, Pydantic, OpenAI client |
| `requirements-dev.txt` | Runtime + pytest, ruff |
| `requirements-ml.txt` | Runtime + numpy, pandas, scikit-learn |
