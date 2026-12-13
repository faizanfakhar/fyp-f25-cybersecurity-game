# Sprint 1 — AI content pipeline and assistant

This sprint connects the FastAPI AI service to the Express API and adds the
admin review/publish workflow required by FR-05, FR-09, and FR-11. Generated
content is treated as a draft until an administrator publishes it.

## What changed

### FastAPI AI service

- `POST /v1/scenarios/generate` generates 1–3 scenarios from module, difficulty,
  attack type, author notes, and recent performance. Every response is validated
  by the same Pydantic model the API exposes.
- `POST /v1/scenarios/validate` validates manually authored scenarios.
- `POST /v1/chat` returns educational hints. A direct-answer filter replaces
  replies that name the correct option or say "the answer is".
- OpenAI failures or a missing key use deterministic offline fallbacks, marked
  with `"fallback": true` (NFR-13).
- AI endpoints require `X-Internal-Key` when `INTERNAL_API_KEY` is configured.

### Express scenario lifecycle

New collections/documents:

```text
scenarios/{scenarioId}
  title, description, module, attackType, difficulty
  content: { choices, correctOptionId, explanation, clues }
  status: draft | published | rejected
  source: ai | manual
  aiModel, fallback, generatedAt
  createdBy, updatedBy, reviewedBy, reviewedAt, createdAt, updatedAt
```

Admin routes (require `admin` claim or Firestore role fallback):

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/admin/scenarios` | List drafts/published/rejected, optional filters |
| `POST` | `/api/admin/scenarios` | Create a manual draft |
| `POST` | `/api/admin/scenarios/generate` | Call FastAPI and save AI drafts |
| `GET` | `/api/admin/scenarios/:id` | Read one scenario with answer key |
| `PATCH` | `/api/admin/scenarios/:id` | Edit content |
| `PATCH` | `/api/admin/scenarios/:id/status` | Publish, reject, or return to draft |
| `DELETE` | `/api/admin/scenarios/:id` | Delete |

Player routes:

- `GET /api/scenarios` — published only, optional `module` filter.
- `GET /api/scenarios/:id` — one published scenario.
- Answer keys, explanations, and clues are stripped from the player projection.
- `POST /api/chat` — authenticated assistant call; logs the exchange in
  `chatLogs` with model, token count, fallback, and filter status.

Firestore rules now deny all client reads/writes to `scenarios`; even admins go
through the Express API. This prevents a published scenario document from
leaking `correctOptionId` to a player's browser.

### Web client

- Admin sidebar now includes a functional **Scenarios** section:
  - generate AI drafts by module/type/difficulty,
  - create and edit scenarios with the form-based authoring flow,
  - publish/unpublish and delete drafts,
  - see offline fallback and AI source badges.
- A floating **Sentinel Assistant** is available inside the phishing and banking
  missions. It sends only visible scenario context and recent history; the
  correct answer is never included in the request.
- Chat UI keeps the last 10 exchanges per session.

## Environment

Add to `server/.env`:

```env
AI_SERVICE_URL=http://localhost:8001
INTERNAL_API_KEY=change-me
```

Use the same internal key in `ai-service/.env`:

```env
INTERNAL_API_KEY=change-me
```

## Verification

```bash
# Server
cd server
npm test

# AI service
cd ai-service
.venv/bin/ruff check .
.venv/bin/python -m pytest

# Web
cd client/fyp-f25-cybersecurity-game
npm run lint
npm run build
```

The Sprint 1 implementation was also exercised against the real Firebase
project:

1. Created a temporary admin user with an `admin: true` claim.
2. Generated a scenario draft through FastAPI (offline fallback path).
3. Published it through the Express admin API.
4. Confirmed the player feed returned choices without answer-key fields.
5. Sent a chat message and verified the assistant reply and log write.
6. Deleted the scenario, chat log, and temporary user.

## Current limitations / next sprint

- Published AI scenarios are exposed through the API but are not yet rendered by
  the mission player. The existing phishing/banking missions still use their
  hand-built virtual environments.
- The attempt engine still uses `server/content/missions.js` for answer keys.
  Dynamic scenario attempts need a server-side answer lookup and a generic
  scenario renderer.
- Editing a published scenario keeps it published. Add a review-required state
  if four-eyes approval is needed for production.
- The leaderboard still uses the transitional `users` list. A dedicated public
  projection remains on the roadmap.
- The web bundle is still one large chunk; code splitting remains deferred.
