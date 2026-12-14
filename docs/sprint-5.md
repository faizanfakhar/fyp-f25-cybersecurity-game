# Sprint 5 — Scenario runtime, Attack Director, endpoints (Phase 3)

Attacks now run in the world. The server picks what each location serves,
judges every answer and owns all consequences; the client stages the attack,
shows the defence UI and the server's debrief.

## What changed

### Server

- **Scenario schema** (`content/scenarioSchema.js`, `cityScenarioSchema`): one
  Zod schema per defence type (D, T, I, M) joined on `defence.type`, `{{var}}`
  placeholders checked against every variant (≥ 3), Talk trees checked (known
  nodes, exactly one of next/end, no loops, at least one blocked ending),
  upgrade modifiers, flag weights. `content/scenarios/index.js` validates all
  content at load: broken content stops the server.
- **Locations** (`content/locations.js`): unlock chain from GAME_PLAN §3.
- **Mini-game limits** (`content/minigames.js`): max score, min / max duration,
  max events for the nine planned games.
- **Attack Director** (`services/director.js`, pure): knockout replay first;
  never the previous scenario; unplayed first; weighted towards attack types
  the player blocks least, times `flagWeights`; a variant other than the last.
- **Rules** (`services/encounterRules.js`, pure): rendering, player-safe
  payloads, evaluation per defence type, stars, XP (improvement only), meter
  deltas with upgrade scaling, knockout at Security Health 0 (restored to 50),
  unlocks, per-location progress.
- **Service + routes** (`services/worldService.js`, `routes/worldRoutes.js`):
  encounters `armed → active → done` in `encounters/{id}`; world state in
  `users/{uid}.worldState`; XP also added to `totalScore` / `level`.
- **Reference content**: #2 parcel smishing (Home, D, phone SMS), #5 USB drop
  (D, object), #8 ATM skimmer (I, object, bystander prop), #9 bank vishing
  (T, phone call, timed lines). Phase 4 adds #1, #3, #4, #6, #7.
- **Firestore rules**: `encounters/{id}` denied to clients.

### Client

- **ScenarioRunner** (`systems/ScenarioRunner.js`, plain JS, tested with a
  fake API): reads world state (meters, unlocks), arms an encounter on every
  location change, fires the trigger (E on the object, a phone notification
  after a delay, or a timer), begins, sends answers, shows the debrief, re-arms.
  Stale responses after a location change are dropped; offline shows one toast.
- **Defence UIs** (`ui/encounter/`): `DecisionPanel` (single / multi select,
  SMS / email / pop-up artefact), `DialogueOverlay` (typewriter, transcript,
  countdown that sends the node's timeout choice), `InvestigationPanel` +
  `scenes/InvestigationMode.js` (camera eases to the object, numbered glowing
  hotspots clickable in 3D or in the panel, optional bystander),
  `MiniGamePanel` + `minigames/registry.js` (launcher; no games yet),
  `DebriefCard` (outcome, stars, XP, meter changes, knockout, lesson, red
  flags, real-life action, "What was right?").
- **Cyber Sense** (`ui/encounter/CyberSense.jsx`): pulsing amber screen edge
  and badge while an attack is live; the hint line is in the defence UI.
- **Session**: new `encounter` status freezes input like the phone; Calls and
  Messages show Answer / Open on armed phone attacks.
- `docs/SCENARIO_AUTHORING.md`: how to write a scenario.

## Checked in the browser (dev, real API + Firestore)

| Flow | Result |
|---|---|
| #5 USB, wrong answer | breach, Security −25, Privacy −10, HUD updated, answers revealed |
| #9 call rings after 25 s | Cyber Sense + toast, Calls → Answer, two talk steps with countdown, blocked ★★★ +90 XP |
| #8 ATM investigation | camera frames ATM, 3D clicks flag hotspots, blocked ★★ +53 XP |
| Reload mid-investigation | the same encounter is served again and resumes |
| #2 SMS at Home after 6 s | Messages → Open, multi-select, blocked ★★★ +60 XP |
| #5 again, other variant | blocked ★★★ +50 XP; `newlyUnlocked: ["mail"]`, Mail Centre door opens |
| Mail Centre (no scenarios yet) | no encounter armed, nothing breaks |

Pointer lock returns after every debrief (Continue is the user gesture).

## Tests

Server 74 (`node --test`): content validation, director, rules (no answer
leaks in any payload, every placeholder rendered), the full encounter flow on
an in-memory Firestore. Client 85 (Vitest): runtime helpers and the runner
with a fake API, bus and timers. CI already runs both suites.

## How to run

```bash
cd server && npm run dev                                   # http://localhost:5001
cd client/fyp-f25-cybersecurity-game && npm run dev        # http://localhost:5173/play
firebase deploy --only firestore:rules                     # encounters rule
```

## API changes

| Method | Path | Body → response |
|---|---|---|
| GET | `/api/world/state` | → `{ unlockedLocations, meters, upgrades, flags, stars, xp, totalScore, level, locations[] }` |
| POST | `/api/director/next` | `{ location }` → `{ encounter: { id, status, scenarioId, title, attackType, defenceType, staging, hint } \| null }` (403 if locked) |
| POST | `/api/encounters/:id/begin` | → `{ id, story, hint, cyberSense, parTimeSec, defence }` (no answers) |
| POST | `/api/encounters/:id/respond` | D `{ optionIds }` · T `{ nodeId, choiceId }` · I `{ flagged, decisionId }` → `{ done: false, node }` or `{ done: true, result }` |
| POST | `/api/encounters/:id/minigame` | `{ gameId, score, durationMs, events }` → `{ done: true, result }`; 400 on impossible values |

GAME_PLAN §9 changed: encounters use `/api/encounters` rather than the legacy
`/api/attempts` routes (noted there).

## Known issues

- No mini-game is built yet; an M scenario shows "arrives in a later update"
  and can be left for later. Router Setup and Password Forge come in Phase 4.
- Only 4 scenarios exist, so blocking them unlocks the Mail Centre; later
  locations stay locked until their content exists.
- The par-time star counts from `begin`, so leaving an encounter open (reload,
  "Not now") costs the speed star.
- Cyber Sense is always on; difficulty / New Game+ switches arrive in Phase 7.
- The debrief AI tip arrives in Phase 8.
- The Firestore rules change is not deployed yet.
