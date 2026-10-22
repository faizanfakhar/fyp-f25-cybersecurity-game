# Sentinel AI Service

Internal FastAPI microservice for AI/ML features. The Express API is the only
public entry point; this service should stay private.

## Setup

```bash
cd ai-service
uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python -r requirements-dev.txt -r requirements-ml.txt
cp .env.example .env   # then fill in OPENAI_API_KEY
```

## Run

```bash
.venv/bin/uvicorn app.main:app --reload --port 8001
```

- Health: <http://localhost:8001/health>
- OpenAPI docs: <http://localhost:8001/docs>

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
