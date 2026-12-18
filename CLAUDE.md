# CLAUDE.md — CyberCity (FYP F25-32)

"AI-Driven Cybersecurity Awareness Game with Virtual Environment and Industrial
Simulation AI-Threat" — BSSE Final Year Project, The University of Lahore.

**CyberCity** is a single-player 3D open world. The player walks a small city,
enters 7 locations, and defends against everyday cyber attacks (phishing,
smishing, vishing, skimmers, ransomware, ICS attacks). The full design is in
[docs/GAME_PLAN.md](docs/GAME_PLAN.md): read it before any gameplay work. The
state of every existing file is in [docs/AUDIT.md](docs/AUDIT.md).

## Pinned stack (do not upgrade without asking)

| Layer | Tech |
|---|---|
| Gameplay engine | **phaser@3.90.0** + **@enable3d/phaser-extension@0.26.1** (three.js **0.171.0**, ammo.js physics). Exact versions, no caret. Enable3D does **not** support Phaser 4. |
| App shell + overlays | React 19, Vite 8, Tailwind 4, react-router 7, Zustand, oxlint |
| React ↔ Phaser | one `EventBus` (event names in one constants file) + shared Zustand stores |
| API | Express 5 (CommonJS), Zod 4, Firebase Admin, `node:test` |
| AI service | Python 3.12, FastAPI, Pydantic 2, OpenAI SDK (Groq via OpenAI-compatible endpoint from Phase 8), pytest, ruff |
| Data | Firebase Auth + Firestore (rules + indexes in `firebase/`) |
| Mobile | Expo 56 / React Native 0.85; from Phase 9 it plays the web game in `react-native-webview` |
| Assets | CC0 low-poly packs in one style (Kenney / Quaternius), compressed with gltf-transform, credited in `docs/ASSETS.md` |

## Folder map

```
client/fyp-f25-cybersecurity-game/   React web app (Vite) — the game lives here
  src/pages/{auth,player,admin}/     app-shell pages
  src/game/MissionRunner.jsx         legacy server-driven mission player (retired by Phase 6)
  src/game/viewers/                  email / webpage / siem / access viewers (reused in-world)
  src/game/world/                    legacy React Three Fiber backdrop (→ legacy-stage/ in Phase 1)
  src/game/engine/ scenes/ player/   Phaser + Enable3D engine (Phase 1+)
  src/game/store/ systems/           Zustand stores, ScenarioRunner etc. (Phase 1/3+)
  src/services/apiService.js         all Express API calls
server/                              Express API — the only judge of scores/progress
  content/missions.js                legacy missions (tutorial, phishing, banking, corporate, healthcare)
  content/scenarios/<location>.js    CyberCity scenarios (Phase 3+)
  content/scenarioSchema.js          Zod schemas  ·  content/badges.js
  services/                          scoring, attempts, scenarios, admin users, aiClient,
                                     worldService + director + encounterRules (CyberCity)
  routes/  middleware/  test/
ai-service/app/                      FastAPI: providers, fallbacks, security, models
firebase/                            firestore.rules, firestore.indexes.json
mobile/                              Expo app (has its own mobile/CLAUDE.md: read Expo v56 docs)
docs/                                GAME_PLAN, AUDIT, sprint-N notes, ASSETS, SCENARIO_AUTHORING, AI
.github/workflows/ci.yml             lint + build + tests on push/PR
```

## Commands

Web client (`client/fyp-f25-cybersecurity-game/`):
```bash
npm install
npm run dev        # http://localhost:5173
npm run lint       # oxlint
npm run build      # vite build
npm test           # vitest (added in Phase 1)
```

Server (`server/`):
```bash
npm install
cp .env.example .env     # Firebase service account values
npm run dev              # node --watch, http://localhost:5001
npm test                 # node --test test/*.test.js
npm run set-admin -- <uid-or-email>
```

AI service (`ai-service/`):
```bash
uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python -r requirements-dev.txt -r requirements-ml.txt
cp .env.example .env
.venv/bin/uvicorn app.main:app --reload --port 8001
.venv/bin/ruff check .
.venv/bin/python -m pytest
```

Mobile (`mobile/`):
```bash
npm install
npx expo start      # no lint/test scripts yet
```

Firestore rules/indexes: `firebase deploy --only firestore:rules,firestore:indexes`

## Working rules

1. **Server-authoritative.** The client sends choices, mini-game result
   summaries and timings; the server computes scores, stars, meters, unlocks,
   upgrades and flags and writes them with the Admin SDK. Never add a client
   write path for scored fields. Firestore rules must keep blocking them.
2. **Answers never reach the browser early.** Payloads sent before a response
   carry no correct option, evidence flags or pass thresholds that reveal the
   answer.
3. **No secrets in code.** New config goes into the relevant `.env.example`
   with a placeholder. Never commit `.env` or service-account JSON.
4. **Awareness-only content.** Scenarios teach recognition and defence. No
   working attack instructions, no real brands, real people or real plant
   names. Use fictional Pakistani-context names, banks, couriers; amounts in
   rupees.
5. **No AI calls during play.** Attacks use stored, admin-approved variants.
   Live AI is only Cyber Buddy and debrief tips, with caching and fallbacks.
6. **Pinned engine.** Never upgrade Phaser, Enable3D or three without asking.
7. **Performance budget.** 60 fps desktop / 30 fps phones, < 150 draw calls,
   < 300k triangles on screen, instanced props, interiors loaded on entry.
8. **Testable logic.** Keep game rules (mini-game scoring, director weighting,
   consequence maths, input→movement maths) in plain JS modules outside Phaser
   scenes, with unit tests.
9. **Small commits, conventional messages** (`feat:`, `fix:`, `docs:`,
   `chore:`, `test:`, `refactor:`). Work on `feature/cybercity`.
10. **Every phase ends with `docs/sprint-N.md`** (what changed, how to run,
    API changes, known issues), following sprint-0 to sprint-2.
11. **Lint, build and all tests pass** before a phase is called done; CI must
    run any new test suite.

## Phase → sprint note

| Phase | Scope | Note |
|---|---|---|
| 0 | Context files, audit, branch | (this file, AUDIT.md) |
| 1 | Phaser + Enable3D foundation, player, stores, `/play` | sprint-3 |
| 2 | City, interiors, HUD, phone | sprint-4 |
| 3 | Scenario runtime, director, endpoints | sprint-5 |
| 4 | Home + Street | sprint-6 |
| 5 | Mail Centre + SecureBank, upgrades | sprint-7 |
| 6 | Nexus Corp + Hospital, retire R3F | sprint-8 |
| 7 | Power Plant + finale | sprint-9 |
| 8 | AI pipeline, Cyber Buddy | sprint-10 |
| 9 | Mobile WebView, analytics | sprint-11 |
| 10 | Polish, study, release, Phase 2 docs | sprint-12 |
| V | Visual upgrade (render, city, characters, interiors, UI) — docs/VISUAL_UPGRADE_PLAN.md | sprint-13 |
