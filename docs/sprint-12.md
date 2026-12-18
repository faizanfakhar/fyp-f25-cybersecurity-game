# Sprint 12 — Phase 10: polish, study, release

Branch `feature/cybercity`. Commits `d607168` … (this note). Last phase of the
CyberCity plan.

## What changed

**Audio** (`src/game/audio/`)
- One shared AudioContext (`context.js`) handed to Phaser's sound manager, so
  Phaser suspends and resumes it on blur, focus and unlock. Three buses (music,
  effects, ambience) follow the volume sliders.
- `music.js`: a procedural 4-bar loop per location plus an "alert" track for
  the final attack, a lookahead scheduler and crossfades. `AudioDirector.js`
  plays location music and ambience, ducks music during attacks, plays the
  attack sting, the outcome stingers, the final-attack siren, the phone notify
  sound and UI clicks, and captions each cue. No audio files are used.

**Accessibility**
- Subtitles for voice notes and sound cues (`captionStore`, `Captions.jsx`).
- Colour-safe palette: Tailwind colour variables are remapped on
  `html.colour-safe`; the HUD uses Okabe–Ito colours with icons and a "⚠ Low"
  label, so colour is never the only cue.
- Reduce motion (follows the OS setting by default): no camera shake, instant
  typewriter text, CSS animation off except the deepfake lip-sync cue.
  Separately, every flashing light is capped at 3 Hz (`systems/motion.js`); the
  Packet Firewall alarm, which flashed at about 4.8 Hz, now pulses at 1 Hz.
- Text size (normal, large, extra large), remappable keys with swap-on-conflict
  (`player/keyBindings.js`), visible focus, and a keyboard-operable tabbed
  Settings panel (Graphics, Audio, Accessibility, Controls).

**Settings follow the account.** `GET/PUT /api/me/settings` (Zod-validated,
merged in a transaction) plus a debounced `settingsSync`.

**Loading and errors.** The game shows a loading card with one of 16 awareness
tips, and a tip line under scene fades. A health-checked "Can't reach the
CyberCity server" screen has a Retry button. In-game, an offline banner offers
Reconnect.

**Awareness study.**
- A 15-question quiz (`content/studyQuiz.js`) with a consent screen for new
  accounts only.
- The post-test unlocks after 30 minutes and 3 attacks (both env-configurable).
  Questions are shuffled per player and phase. Players can withdraw from the
  profile.
- Admin → Study shows the summary, the paired t-test, Cohen's d_z, the
  per-question chart and an anonymised CSV export.
- The statistics (`services/stats.js`) are checked against t-tables.

**End-to-end tests.** A Playwright suite (`e2e/`) runs on the Firebase Auth
and Firestore emulators and in CI. It covers register and login, study consent,
Home #2 blocked, Home #2 breach, and an admin approving an AI variant. Its first
run found that the touch look layer covered the HUD phone button (fixed).

**Release.** `firebase.json` Hosting config (SPA rewrite, cache and security
headers), a `render.yaml` blueprint for the API and AI service, a client
`.env.example`, a new README, SETUP_GUIDE (local, tests, phone, deploy, release
checklist), `npm run demo-world` (server script that opens a chosen location on
a demo account, logic in `services/demoWorld.js`), audio credits, `docs/KNOWN_ISSUES.md`, the Phase 2 report drafts in
`docs/phase2/`, and the demo script `docs/DEMO_SCRIPT.md`.

## Tests

| Suite | Result |
|---|---|
| Client lint (oxlint) | clean |
| Client Vitest | 231 passed (13 files): +21 in `polish.test.js` |
| Client build | OK |
| Server `node:test` | 172 passed: +11 in `study.test.js`, +3 in `demoWorld.test.js` |
| AI service ruff + pytest | clean, 46 passed (unchanged) |
| Mobile lint + tests | clean, 8 passed (unchanged) |
| e2e Playwright | 5 passed (~1 min, SwiftShader WebGL) |

## How to run

```bash
cd e2e && npm install && npx playwright install chromium && npm test   # needs Java 21+
```

Study gating for a quick manual try: `STUDY_POST_MIN_MINUTES=0 STUDY_POST_MIN_ATTACKS=1 npm run dev` in `server/`.
Everything else: [SETUP_GUIDE.md](../SETUP_GUIDE.md).

## API changes

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET / PUT | `/api/me/settings` | player | saved settings (partial update) |
| GET | `/api/study` | player | study status and the next step |
| POST | `/api/study/consent` | player | `{ agree }` |
| POST | `/api/study/withdraw` | player | withdraw, excluded from results |
| GET / POST | `/api/study/quiz/:phase` | player | `pre` or `post` questions (no answers) and submission |
| GET | `/api/admin/study/summary` | admin | counts, scores, t-test, per question |
| GET | `/api/admin/study/export.csv` | admin | anonymised CSV |

New env: `STUDY_POST_MIN_MINUTES=30`, `STUDY_POST_MIN_ATTACKS=3` (server). The
client has `VITE_FIREBASE_EMULATORS` (e2e only). Firestore rules: `studyResults`
is server-only.

## Not done in this sprint (needs a browser, a phone or accounts)

- Performance pass before/after numbers, bug bash on the deployed build,
  screenshots: planned with Claude in Chrome.
- Phone fps and the device checklist.
- Actual deployment (Firebase and Render accounts) and the `v1.0.0` tag, after
  the checks above.
- Running the study with participants and filling the Evaluation tables.

## Known issues

See [KNOWN_ISSUES.md](KNOWN_ISSUES.md).
