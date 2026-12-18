# Chapter 5 (draft): Implementation

## 5.1 Overview

CyberCity was built in ten phases on the `feature/cybercity` branch, each closed
by a sprint note (`docs/sprint-3.md` to `docs/sprint-12.md`) with lint, build and
all tests passing in CI. The code is a monorepo:

| Folder | Role | Size (approx.) |
|---|---|---|
| `client/fyp-f25-cybersecurity-game/` | React app shell, Phaser + Enable3D game, admin panel | **TODO: `cloc src`** |
| `server/` | Express API, content (28 scenarios), game rules | **TODO** |
| `ai-service/` | FastAPI AI pipeline | **TODO** |
| `mobile/` | Expo app (WebView + bridge) | **TODO** |
| `e2e/` | Playwright tests | — |

## 5.2 Game engine integration

- **One engine for 3D and 2D.** Phaser 3.90 runs the loop and input; Enable3D's
  `Scene3D` adds a three.js 0.171 renderer and ammo.js physics. The city and six
  interiors are 3D scenes; the nine mini-games are ordinary Phaser 2D scenes
  launched on top while the 3D scene pauses (`WorldScene` handles `MINIGAME_LAUNCH`; `minigames/registry.js` maps game ids to scenes).
- **Lifecycle safety.** `createGame.js` creates the WebGL context itself, releases
  Enable3D's probe contexts and disposes every three.js renderer on unmount, so
  repeated visits to `/play` never leak GPU contexts (Chrome allows ~16).
- **React ↔ Phaser.** One `EventBus` with every event name in `engine/events.js`,
  plus Zustand stores (`session`, `world`, `player`, `encounter`, `phone`,
  `settings`, `caption`). Scenes write through a small `bridge.js`; React reads
  with selectors, so a 60 fps loop never re-renders React more than needed
  (positions are throttled to 5 Hz).
- **Player.** `PlayerController` moves an ammo.js capsule; movement maths
  (`movement.js`) and touch-stick maths (`touchInput.js`) are plain modules with
  unit tests. `ThirdPersonCamera` follows with collision against walls.
- **Content staging.** Interiors are data (`scenes/interiors/layouts.js`): props,
  colliders, interactables and named staging props that a scenario reveals
  while it is armed. Models are Kenney CC0 glTF files compressed with meshopt;
  every model has a low-poly prefab fallback.

## 5.3 Server-authoritative game rules

- **Scenario content** (`server/content/scenarios/*.js`) is validated at start-up
  by a Zod schema (`scenarioSchema.js`): placeholders filled by every variant,
  defence shape per type, staging targets, consequences.
- **Attack Director** (`services/director.js`): unplayed scenarios first, then
  not-yet-blocked ones, never the last one, weighted by the player's success
  rate per attack type and by flags; tutorial and prerequisite rules.
- **Encounters** (`services/worldService.js`): `armed → active → done` in
  Firestore transactions. `publicDefence()` strips correct options, evidence
  flags and pass scores before anything is sent.
- **Judging** (`services/encounterRules.js`): Decision, Investigation,
  Talk-tree stepping, mini-game plausibility (score range, duration limits,
  event counts) and server re-scoring for Red-Flag Hunt, Log Detective and Patch
  Rush; stars (block + accuracy + par time), XP only for improvement, meters,
  flags, knockout and unlocks.
- **Shop and upgrades** (`services/shopService.js`): purchases in a transaction,
  each logged to `purchases` for analytics.
- **Firestore rules** deny every client write to scores, world state, attempts,
  encounters, pool variants, study results and logs.

## 5.4 AI pipeline

- FastAPI service with a provider layer (Groq by default through the OpenAI SDK),
  a per-minute limiter, retries with back-off and `ProviderUnavailable` fallback.
- **Variants**: versioned prompt (`variants.v1`), JSON output validated per item
  with Pydantic, one retry with the reasons, then drop; a safety filter rejects
  real brands/people, operational content and real-format identifiers. The API
  stores drafts in `scenarioPool`; admins edit, approve or reject; every action
  is audited. The Director uses approved variants (cached 60 s) next to authored
  ones; the chosen variant is frozen on the encounter.
- **Cyber Buddy** (`/api/chat`): server-built context, answer-word filtering
  while an attack is open, per-player rate limits, cached first questions,
  fixed-tip fallback. **Debrief tip**: one line, cached per attack type.

## 5.5 Mobile

The Expo app (`mobile/`) loads the game's `/play` route in a landscape WebView.
After the page announces itself with a nonce, the app posts the Firebase ID
token over `postMessage` (never in the URL); the page asks for a fresh token
before expiry or after a 401. App backgrounding and the Back button pause the
game. Inside the WebView the game picks a phone quality preset (no shadows,
pixel ratio 1.5, 3 NPCs, 256 px textures, 70 m draw distance) and shows touch
controls.

## 5.6 Polish (Phase 10)

- **Audio**: one AudioContext shared with Phaser's sound manager; music, effects
  and ambience buses; procedural music per location; stingers for attack and
  outcome; siren during the final attack; all synthesised.
- **Accessibility**: captions store and overlay; colour-safe palette through
  Tailwind 4 CSS variables; reduce-motion (camera shake, blinking, typing
  effects, CSS animations off, except the deepfake lip-sync cue); a 3 Hz cap
  on all flashing; text size via the root font size; remappable keys with swap
  on conflict; keyboard-operable tabbed settings.
- **Settings** saved to the profile (`PUT /api/me/settings`, Zod-validated) with a
  debounced sync.
- **Resilience**: a health-checked "server unreachable" screen and an in-game
  offline banner with Retry.
- **Study** (`services/studyService.js`, `services/stats.js`): see Chapter 7.

## 5.7 Key algorithms (for the report's pseudo-code)

1. Director weighting — `director.js: scenarioWeight()`.
2. Star rating — `encounterRules.js: starsFor()`.
3. Red-Flag Hunt scoring — `encounterRules.js: scoreHunt()`.
4. Paired t-test — `stats.js: pairedTTest()` with `incompleteBeta()` for the p-value.
5. Procedural music — `audio/music.js: loopEvents()`.

**TODO:** add 2–3 screenshots per subsection from the deployed build.
