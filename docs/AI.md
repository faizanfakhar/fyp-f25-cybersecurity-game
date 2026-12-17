# AI in CyberCity

CyberCity uses AI in three places, and never while an attack is being judged:

| Use | When it runs | Where it is stored | If the AI is down |
|---|---|---|---|
| **Scenario variants** | An admin presses *Generate* | `scenarioPool` drafts, approved by an admin | No drafts. The game keeps using the content-file variants. |
| **Cyber Buddy** (phone chat) | A player asks a question | In-memory answer cache. `chatLogs` for review. | A fixed tip for the nearby attack type |
| **Debrief tip** | After the verdict, once per attack type × outcome × skill band | Firestore `tipCache` | A fixed tip for the attack type |

Attacks come only from stored, admin-approved text (CLAUDE.md rule 5). The browser never talks to the AI service. Express calls it with a shared internal key, and the AI service is never exposed publicly.

```
browser ──► Express (/api/admin/scenarios/*, /api/chat, /api/encounters/:id/tip)
               │  verifies the user, works out safe context, caches, rate-limits
               ▼
            FastAPI ai-service (/v1/scenarios/variants, /v1/buddy, /v1/tips)
               │  prompt templates, validation, safety checks, retries, limiter
               ▼
            Groq (OpenAI-compatible)  |  OpenAI  |  none
```

## 1. Providers and switching

All provider settings live in `ai-service/.env` (copy `.env.example`). The API key is never committed.

| Variable | Default | Meaning |
|---|---|---|
| `AI_PROVIDER` | `groq` | `groq`, `openai` or `none` (fixed fallbacks only) |
| `GROQ_API_KEY` | — | Key from console.groq.com (free tier is enough) |
| `OPENAI_API_KEY` | — | Used when `AI_PROVIDER=openai` |
| `AI_API_KEY` | — | Optional. If set, it overrides either key above. |
| `AI_BASE_URL` | Groq: `https://api.groq.com/openai/v1` | Any OpenAI-compatible endpoint |
| `AI_MODEL` | Groq: `llama-3.3-70b-versatile`. OpenAI: `gpt-4o-mini`. | Model name |
| `AI_REQUESTS_PER_MINUTE` | 25 | Our own limiter, kept below Groq's free-tier limit |
| `AI_MAX_RETRIES` / `AI_BACKOFF_BASE_SEC` | 3 / 1.0 | Retries for 429, timeouts and 5xx. Honours `Retry-After`. |
| `AI_TIMEOUT_SEC` | 20 | Per provider call |
| `INTERNAL_API_KEY` | — | Must match `server/.env`. It may be blank in local dev only. |

**To switch providers:**

1. Change `AI_PROVIDER`, plus the key (and `AI_MODEL` if you like).
2. Restart uvicorn.
3. Check that `GET http://localhost:8001/` reports the provider, the model and `aiConfigured: true`.

Groq is used through the OpenAI SDK (`AsyncOpenAI(base_url=…)`), so any OpenAI-compatible host works the same way.

## 2. Scenario variants (`POST /v1/scenarios/variants`)

A CyberCity scenario fixes the story, the defence and which choices are safe. Its text has `{{slot}}` placeholders, such as sender, link, amount or log line. Each scenario has three content-file variants that fill them. **The AI writes only new slot values.** It can't change what the right answer is, and it never sees the answers.

**Pipeline:**

1. **Request** (Express, `variantPool.generationRequest`):
   - The scenario's title, location, attack type, difficulty, story and hint.
   - Its slots, with the content variants' values as examples.
   - The count (1–5) and optional admin notes.
   - No options, flags, evidence or scores are sent.
2. **Prompt** (`ai-service/app/prompts/variants.v1.md`):
   - Templates are versioned by file name: `<name>.v<N>.md`. The highest N is used.
   - The version (for example `variants.v1`) is stored on every draft.
   - To change a prompt, add `variants.v2.md` rather than editing v1, so old drafts stay traceable.
3. **Validation** (`app/variants.py`), per item:
   - The slots match exactly. Each value is non-empty text of at most 200 characters, with no `{{ }}`.
   - Values keep the same `|`-separated format as the examples (log lines).
   - A value is a URL if the examples are.
   - The safety check passes.
   - The value is not a copy of an example.
4. **Retry once, then drop.** Failed items are asked for again once, with the reasons as feedback. Items that still fail are dropped and reported (`dropped[]`).
5. **Server re-check** (`server/services/variantPool.js`):
   - Every draft is checked again by adding it to the real scenario and running the full Zod `cityScenarioSchema`. This covers log-line columns, hunt segments and every placeholder filled.
   - Drafts that fail are not saved.
6. **Draft** saved to Firestore `scenarioPool/{id}`:
   - Status: `{ scenarioId, vars, status: "draft" }`.
   - Provenance: `provider, model, promptVersion, createdAt, createdBy`.
   - Review fields: `reviewedAt, reviewedBy, edited, rejectReason`.

**Admin review** (*Admin → Scenarios*):

- Generate form, status and scenario filters.
- A side-by-side in-game preview of the draft next to the first content variant. It uses the same staging and defence payloads players get, drawn by the game's own components.
- Slot editor, Approve, and Reject with a reason.
- Every action is written to `adminAuditLogs` (`pool.generate`, `pool.edit`, `pool.approve`, `pool.reject`).
- Editing an approved variant sends it back to draft.

**Director:**

- `worldService.nextEncounter` adds a scenario's approved pool variants to its content variants. They are cached for 60 s and invalidated on approve, reject and edit.
- `director.pickVariant` then chooses as before, never repeating the last variant.
- The chosen pool variant's text is stored on the encounter (`poolVariant`), so later edits or a rejection never change an attack already in progress.
- Content variants remain the fallback: with no approved pool entries, nothing changes.

The final event (#28) has no variants of its own and can't be generated.

## 3. Cyber Buddy (`POST /api/chat` → `/v1/buddy`)

- The client sends `{ message, history (≤10 turns), location? }` and nothing else.
- **Safe context**: Express reads the player's open encounter at that location and passes only `location`, `attackType` and `encounterOpen`. Armed counts as open.
- **While an attack is open**:
  - The prompt (`chat.v1.md`) tells Buddy to coach, not to give a verdict.
  - Replies are filtered for answer labels ("scam", "safe", "legit", "phishing"…), since the server sends `answerLabels`.
  - A filtered reply becomes the fixed tip.
- **Safety**:
  - `sanitize_chat_reply`, plus the same safety check as variants.
  - Replies are capped at about 90 words.
- **Cache**:
  - First questions (no history) are cached in memory for 6 h, keyed by the normalised question, the attack type and the open flag.
  - Up to 300 entries (LRU).
  - Fallbacks are never cached.
- **Rate limit**:
  - 8 questions a minute and 120 a day per player, in memory per server process.
  - This sits on top of the global `/api/chat` limit of 60 per 15 min per IP.
- **Fallback**:
  - Any AI error gives `content/tips.js` → `FIXED_TIPS[attackType]`, or a general tip.
  - The phone labels it "Saved tip (AI unavailable)".
- Every exchange is logged to `chatLogs` (admin-readable only). The log holds the question, the reply, the model, the fallback, filtered and cached flags, and the context.

## 4. Debrief tip (`GET /api/encounters/:id/tip` → `/v1/tips`)

- The tip is only available after the verdict (409 before) and only to the encounter's owner.
- **Key**: `attackType__outcome__band`.
  - Outcome is blocked or breach; a contained breach counts as breach.
  - Band comes from the player's success rate on that attack type: `low` (<50%), `mid` (<80%), `high` or `unknown`.
- With 20 attack types × 2 outcomes × 4 bands there are at most 160 tips, so after warm-up nearly every debrief is a Firestore read.
- **Rules** (`tip.v1.md`): one tip of at most 220 characters, no answer, safe.
- The AI service has a 5 s timeout. On failure the fixed tip is shown and nothing is cached.
- The debrief card never waits for the tip. It appears when ready and is labelled "AI-generated" when it is.

## 5. Safety checks (`ai-service/app/safety.py`)

Applied to every variant value, Buddy reply and tip:

- **Real brands**: global tech, banks, wallets, telecoms, couriers and public bodies, including Pakistani ones. Common words that are also brand names are left out to avoid false hits.
- **Real people**: politicians, business leaders, celebrities.
- **Operational content**:
  - code fences, shell commands and attack tools;
  - "how to hack/phish/skim";
  - bypassing MFA or antivirus;
  - exploit payloads;
  - step-by-step instructions.
- **Real-format identifiers**: CNIC, card numbers and mobile numbers. Obvious placeholders such as `0300-0000000` are allowed.

Anything flagged is dropped (variants) or replaced by the fixed tip (Buddy, tips). Admin review is the final check for variants.

## 6. Tests

- `ai-service/tests/test_phase8.py` (pytest, mocked provider) covers:
  - config and the limiter;
  - 429 backoff with Retry-After;
  - variants: valid, invalid then retried, dropped, unsafe (brands, people, operational, identifiers), copies, provider unavailable;
  - Buddy filtering and fallbacks;
  - tips, and a fixed tip for every attack type.
- `server/test/variantPool.test.js` covers:
  - generate → draft with provenance;
  - the server re-check;
  - edit, approve and reject with audit logs;
  - the Director serving an approved variant and keeping it after rejection;
  - the content fallback.
- `server/test/buddy.test.js` covers:
  - server-side context with no answers;
  - the cache, rate limits and fallbacks;
  - tip timing, ownership, caching and bands.
- `client/.../src/game/__tests__/buddy.test.js` covers the buddy store (history, location filtering, errors) and the pool preview helpers.

## 7. Running locally

```bash
cd ai-service
cp .env.example .env            # then set GROQ_API_KEY=... (and keep INTERNAL_API_KEY in step with server/.env)
.venv/bin/uvicorn app.main:app --reload --port 8001
curl -s localhost:8001/          # provider, model, aiConfigured, prompt versions
```

`server/.env` needs `AI_SERVICE_URL=http://localhost:8001` (the default) and the same `INTERNAL_API_KEY`. Without a key, everything still works on fixed tips, and *Generate* reports that no provider is configured.
