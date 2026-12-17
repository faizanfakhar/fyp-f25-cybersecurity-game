# Sprint 10 — AI pipeline and Cyber Buddy (Phase 8)

Admin-reviewed AI variants for the scenarios, a Cyber Buddy chat on the phone, and a short personalised tip on every debrief. No AI runs during an attack. The full design is in [AI.md](AI.md).

## What changed

### AI service (`ai-service/`, commit `aca342c`)

- **Providers**: `AI_PROVIDER=groq|openai|none`, with base URL, model and key from env.
  - Groq goes through the OpenAI SDK.
  - `app/llm.py` has a per-minute limiter, 429 backoff (honours `Retry-After`) and retries on timeouts and 5xx. Other errors raise `ProviderUnavailable`.
- **Versioned prompts** in `app/prompts/` (`variants.v1`, `chat.v1`, `tip.v1`).
- **`POST /v1/scenarios/variants`**: Pydantic validation per item, one retry with the reasons, then drop. Safety check, rejection of copies, and the provenance in the response.
- **`POST /v1/buddy`**: Cyber Buddy replies, filtered for answer words while an attack is open, with a fixed-tip fallback.
- **`POST /v1/tips`**: one tip of at most 220 characters, with a fixed-tip fallback.
- **`app/safety.py`**:
  - real brands and people;
  - operational content;
  - real-format CNIC, card and mobile numbers.

### Server (commit `f5cead1`)

- **`services/variantPool.js`** and **`routes/adminScenarioRoutes.js`**: generate, list, edit, approve and reject, as admin only.
  - Drafts are re-checked against the full scenario schema.
  - Every action is written to `adminAuditLogs`.
  - This replaces the legacy mission scenario bank on these paths (missions were retired in Phase 6).
- **The Director uses approved pool variants** alongside the content variants.
  - Pool variants are cached for 60 s.
  - The chosen one is stored on the encounter (`poolVariant`), so edits never change an attack in progress.
- **`services/buddyService.js`**:
  - `POST /api/chat` works out the context on the server, caches first questions, limits each player to 8 a minute and 120 a day, falls back to a fixed tip, and logs to `chatLogs`.
  - `GET /api/encounters/:id/tip` is cached in Firestore `tipCache`.
- **`content/tips.js`**: a fixed tip for every city attack type. `insider` was added on both sides.
- **Firestore fake**: gains `where`, `orderBy` and `limit` for the new tests.
- **Firestore rules**: no change. `scenarioPool` and `tipCache` fall under default-deny and are written by the Admin SDK only.

### Client (commit `b7fef2d`)

- **Admin → Scenarios** is now the AI variant pool:
  - a generate form (scenario, difficulty, count, notes);
  - draft, approved, rejected and all filters, plus a scenario filter;
  - each entry with provenance, issues, and a side-by-side in-game preview against the content variant (the game's own `Artefact` and `Screen` components);
  - a slot editor, Approve, and Reject with a reason.
- **Cyber Buddy phone app** (`game/ui/BuddyApp.jsx`, `game/store/buddyStore.js`):
  - chat with suggested questions and a typing indicator;
  - an "AI-generated" note and a "Saved tip" label on fallbacks;
  - a friendly message on 429.
  - Typing in it doesn't move the player or toggle the phone.
- **Debrief card**: a "Cyber Buddy's tip" line, fetched after the verdict. It never delays the card.
- **`apiService`**:
  - pool and tip calls;
  - a per-call `timeoutMs` (generation is allowed 100 s);
  - errors now carry `status` and `details`.
- Removed the unused legacy `components/AIChatWidget.jsx`.

## Tests

| Suite | Count | New |
|---|---|---|
| ai-service (pytest) | 43 | 35 in `test_phase8.py` (mocked provider: valid, invalid → retry → drop, 429 backoff, unsafe outputs, provider unavailable, Buddy, tips) |
| server (`node --test`) | 147 | 25 in `variantPool.test.js` and `buddy.test.js` |
| client (vitest) | 187 | 9 in `game/__tests__/buddy.test.js` |

- `ruff check .` and `npm run lint` are clean, and `vite build` passes.
- CI already runs ruff and pytest for `ai-service/`.

**Checked in the browser** (account `abc`, `AI_PROVIDER` with no key, so on fallbacks):

- The Cyber Buddy app shows suggested questions, then the typing indicator.
- Its reply is the vishing tip, because the server saw the bank call armed on the Street, labelled "Saved tip (AI unavailable)".
- Typing "p" in the box kept the phone open.
- After blocking the bank call, the debrief showed "Cyber Buddy's tip" from the stored tip.

## How to run

```bash
cd ai-service && cp .env.example .env    # set GROQ_API_KEY, keep INTERNAL_API_KEY equal to server/.env
.venv/bin/uvicorn app.main:app --reload --port 8001
cd server && npm run dev
cd client/fyp-f25-cybersecurity-game && npm run dev
```

Admin → Scenarios needs an admin account (`npm run set-admin -- <uid-or-email>` in `server/`).

## Generated variants playtest

Still to do: generate and approve 3 variants for at least 5 scenarios with a real Groq key, then play them. This needs the Groq key in `ai-service/.env` and an admin account.

## API changes

| Method | Path | Notes |
|---|---|---|
| GET | `/api/admin/scenarios` | CyberCity scenarios with slots and pool counts (was: legacy mission bank) |
| POST | `/api/admin/scenarios/generate` | `{ scenarioId, count 1–5, difficulty?, notes? }` → `{ drafts, dropped, fallback, error, provider, model, promptVersion }`. Limited to 6 a minute per IP. |
| GET | `/api/admin/scenarios/pool` | `?status=draft\|approved\|rejected&scenarioId=` → `{ entries }` with `preview` and `original.preview` |
| PATCH | `/api/admin/scenarios/pool/:id` | `{ vars }`: validated, back to draft |
| POST | `/api/admin/scenarios/pool/:id/approve` | 400 if the variant breaks the scenario |
| POST | `/api/admin/scenarios/pool/:id/reject` | `{ reason? }` |
| POST | `/api/chat` | now Cyber Buddy: `{ message, history?, location? }` → `{ reply, aiGenerated, fallback, cached }` (`context` is no longer accepted) |
| GET | `/api/encounters/:id/tip` | `{ tip, source: cache\|ai\|stored, aiGenerated }`. 409 before the verdict. |

Removed: the legacy `POST /api/admin/scenarios` create, `PATCH /:id`, `PATCH /:id/status` and `DELETE /:id` routes for mission scenarios.

AI service: `POST /v1/scenarios/variants`, `/v1/buddy` and `/v1/tips` (internal key). `GET /` now reports the provider, the model, `aiConfigured` and the prompt versions.

## Known issues

- The Buddy rate limit and answer cache are in memory per server process. With several instances, move them to Firestore or Redis.
- The fallback tip is keyed by the nearby attack type, not by the question, so an off-topic question during an attack gets that type's tip.
- The stored debrief tip for a type often repeats the "In real life" line. AI tips are more varied once a key is set.
- Pool variants are cached for 60 s per server instance. A rejection can take up to a minute to stop new encounters on another instance (encounters already armed keep their text by design).
- The admin preview shows the defence text, not the 3D staging (for example the ATM or the router props).
- Carried over from sprint 9: how-to cards per device, Network Isolator pacing, and the `users` list rule (Phase 9).
