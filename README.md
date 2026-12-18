# CyberCity — AI-Driven Cybersecurity Awareness Game

**FYP F25-32 · BS Software Engineering · The University of Lahore**

CyberCity is a single-player 3D open world. You walk a small Pakistani city, step
into seven places — **Home, the Street, Mail Centre, SecureBank, Nexus Corp, City
Hospital and the Power Plant** — and stop the everyday attacks that happen there:
phishing e-mails, smishing SMS, vishing calls, QR and ATM skimmer scams, MFA
fatigue, fake updates, deepfake video calls, ransomware and attacks on an
industrial control system. Every attack ends with a debrief: what the red flags
were and what to do in real life.

It runs in the browser and, unchanged, inside an Android/iOS app (Expo WebView).

> Screenshots for the report are in `docs/img/` (captured for v1.0.0).

## What's in it

- **28 scenarios in 7 locations** covering 19 attack types, each with 3+
  variants; #28 is the final city-wide coordinated attack. Five defence types:
  Decision (9), Talk — live call dialogue (6), Investigation — inspect objects
  in 3D (3), Mini-game (9) and the Final alert triage (1).
- **9 mini-games** (Phaser 2D): Router Setup, Password Forge, Red-Flag Hunt,
  Log Detective, Packet Firewall, Network Isolator, Patch Rush, Segment the
  Plant, and Ransomware Recovery (the recovery stage after a breach).
- **Attack Director** on the server picks the next attack from your weak
  spots; consequences change three meters (Security Health, Bank Balance,
  Privacy) and unlock or lock things; upgrades can be bought with what you keep.
- **AI, safely**: admins generate scenario variants with an LLM (Groq), review
  and approve them before any player sees them. **Cyber Buddy** answers
  questions on the in-game phone; the debrief adds a short personal tip. No AI
  call ever decides a score.
- **Server-authoritative**: the browser sends choices; the Express API judges
  them and writes scores with the Admin SDK. Firestore rules block every client
  write to scored fields; answers never reach the browser before you respond.
- **Awareness study**: a 15-question quiz before the first play and after a
  30-minute session, with consent, an anonymised CSV export and a paired t-test
  for the evaluation.
- **Accessibility**: subtitles for voice and sound cues, colour-safe palette
  (never colour alone), reduce-motion mode, text size, remappable keys,
  keyboard-only menus. Settings follow your account.
- **Audio**: music per location, ambience, stingers, alarms and UI sounds,
  synthesised with Web Audio (no files to license).
- **Admin panel**: users, AI variant review, gameplay analytics (success by
  scenario and attack type, time to detect, location funnel, most-missed red
  flags, mini-game scores, upgrades) and the study results.

## Controls

| Keyboard / mouse (remappable) | Touch (phones, tablets, the app) |
|---|---|
| **W A S D** or arrows — move · **Shift** — run | Left thumb — move (push far to run) |
| **Mouse** — look · **Space** — jump | Right half — drag to look |
| **E** — inspect, talk, use | Blue button — inspect, talk, use |
| **P** — phone (messages, mail, calls, Cyber Buddy, shop) | 📱 — phone |
| **Esc** — pause, settings, free the mouse · **Tab** — move through menus | ❚❚ — pause |

## Architecture

```mermaid
flowchart LR
  subgraph Client["Browser / Expo WebView"]
    R[React 19 shell<br/>HUD, phone, overlays] <--> EB((EventBus +<br/>Zustand stores)) <--> P[Phaser 3.90 + Enable3D<br/>three.js 0.171 · ammo.js]
  end
  R -- ID token + choices --> API[Express 5 API<br/>scoring · Director · study · admin]
  R -- sign-in --> FA[Firebase Auth]
  API -- Admin SDK --> FS[(Firestore)]
  API -- internal key --> AI[FastAPI AI service<br/>variants · Buddy · tips]
  AI --> LLM[Groq / OpenAI]
  M[Expo app] -- WebView + token bridge --> Client
```

| Part | Path | Stack |
|---|---|---|
| Web game + admin | `client/fyp-f25-cybersecurity-game/` | React 19, Vite 8, Tailwind 4, Phaser 3.90.0, @enable3d/phaser-extension 0.26.1, three 0.171.0, Zustand, Recharts |
| API | `server/` | Express 5, Zod 4, Firebase Admin, `node:test` |
| AI service | `ai-service/` | Python 3.12, FastAPI, Pydantic 2, OpenAI SDK (Groq-compatible), pytest |
| Mobile | `mobile/` | Expo 56 / React Native 0.85, react-native-webview |
| Data | `firebase/` | Firestore rules + indexes, Firebase Auth |
| E2E | `e2e/` | Playwright on the Firebase emulators |

More: [docs/GAME_PLAN.md](docs/GAME_PLAN.md) (design), [docs/AI.md](docs/AI.md),
[docs/SCENARIO_AUTHORING.md](docs/SCENARIO_AUTHORING.md), sprint notes
`docs/sprint-*.md`, and the Phase 2 report drafts in [docs/phase2/](docs/phase2/).

## Quick start

Full instructions, including deployment: **[SETUP_GUIDE.md](SETUP_GUIDE.md)**.

```bash
cd server && npm install && cp .env.example .env && npm run dev          # :5001
cd client/fyp-f25-cybersecurity-game && npm install && cp .env.example .env.local && npm run dev   # :5173
cd ai-service && uv venv --python 3.12 .venv && uv pip install --python .venv/bin/python -r requirements-dev.txt \
  && cp .env.example .env && .venv/bin/uvicorn app.main:app --reload --port 8001                   # optional
```

## Tests

| Suite | Command | |
|---|---|---|
| Web (Vitest) | `npm test` in the client | game rules, mini-game scoring, movement, stores, audio, settings |
| API (`node:test`) | `npm test` in `server/` | scoring, Director, encounters, analytics, study statistics |
| AI (pytest) | `.venv/bin/python -m pytest` in `ai-service/` | providers, safety filters, fallbacks |
| Mobile | `npm test` in `mobile/` | WebView bridge protocol |
| End-to-end | `npm test` in `e2e/` | register/login, first Home attack (both outcomes), admin approval |

CI (`.github/workflows/ci.yml`) runs lint, build and all of them on every push and pull request.

## Credits

- 3D models: **Kenney** CC0 packs (City Kits, Car Kit, Furniture Kit, Mini
  Characters) — see [docs/ASSETS.md](docs/ASSETS.md).
- Music and sound: synthesised in code (no third-party audio).
- Engines and libraries: Phaser, Enable3D, three.js, ammo.js, React, Firebase,
  Express, FastAPI.
- All names, banks, couriers and companies in the scenarios are fictional.

Team F25-32, Department of Software Engineering, The University of Lahore.
See [LICENSE](LICENSE).
