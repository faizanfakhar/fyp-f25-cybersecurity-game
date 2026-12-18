# Front matter and Chapter 1 updates

## Abstract

Cyber-attacks on ordinary people — phishing e-mails, smishing SMS, fake bank
calls, card skimmers, ransomware and attacks on critical infrastructure — keep
growing, while most awareness training is still static slides and quizzes that
do not resemble the moment an attack really happens. This project builds
**CyberCity**, an AI-driven cybersecurity awareness game set in a 3D open world.
The player walks a small fictional Pakistani city, enters seven locations — a
home, the street, a mail centre, a bank, a corporate office, a hospital and a
power plant — and must recognise and stop 28 attack scenarios as they unfold:
messages arrive on an in-game phone, callers talk in real time, objects can be
inspected for red flags, and technical defences are played as mini-games. A
server-side Attack Director chooses the next attack from each player's weak
spots, and every outcome changes the player's security, money and privacy and
ends with a debrief. Large language models are used safely: administrators
generate and approve new scenario variants before players see them, and an
in-game assistant (Cyber Buddy) explains warning signs without giving answers.
The game is built with React, Phaser 3 with Enable3D (three.js), Node.js/Express,
Firebase and a Python FastAPI service, and the same build runs in an Android/iOS
app through a WebView. A pre-test/post-test study with a paired t-test measures
the change in players' awareness. **TODO: one sentence with the study result
(mean improvement, p-value, n) once the study is complete.**

## Technologies Used

| Category | Technologies |
|---|---|
| Frontend (web app and admin panel) | React 19, Vite 8, Tailwind CSS 4, React Router 7, Zustand, Recharts |
| Game engine | Phaser 3.90 with Enable3D 0.26 (three.js 0.171, ammo.js physics) for the 3D world; Phaser 2D scenes for mini-games |
| Audio | Web Audio API (synthesised music and effects), shared with Phaser's sound manager |
| Backend | Node.js 22, Express 5, Zod 4 (validation), Firebase Admin SDK |
| Database and authentication | Firebase Authentication, Cloud Firestore (security rules + indexes) |
| AI service | Python 3.12, FastAPI, Pydantic 2, OpenAI SDK against Groq (default) or OpenAI |
| Mobile | Expo 56 / React Native 0.85 with react-native-webview |
| Testing | Vitest, node:test, pytest, Playwright, Firebase Emulator Suite |
| Quality and CI | oxlint, ruff, GitHub Actions |
| Hosting | Firebase Hosting (web), Render (API and AI service) |
| Assets | Kenney CC0 low-poly 3D packs, compressed with glTF-Transform / meshopt |
| Version control | Git, GitHub |

## 1.3 Objectives (revised)

- Develop an interactive, browser-based **3D open-world** cybersecurity
  awareness game (React with Phaser 3 and Enable3D) in which the player moves
  freely through a city and meets attacks in context.
- Simulate **28 realistic attack scenarios** across seven everyday and
  workplace locations, covering phishing, smishing, vishing, QR and ATM fraud,
  MFA fatigue, malware, ransomware, deepfakes, business e-mail compromise,
  social engineering, IoT and **industrial control system** attacks.
- Teach through **five defence types** — decisions, live dialogue, 3D
  investigation, mini-games and a final multi-alert triage — each followed by
  a debrief of the red flags and the real-life action.
- Adapt the experience with a server-side **Attack Director** that weights the
  next attack towards the player's weakest attack types, and with
  **consequences and upgrades** that persist between sessions.
- Use **AI safely**: an LLM pipeline that produces scenario variants which
  administrators review and approve before use, and an assistant that guides
  without revealing answers; no AI output decides a score.
- Keep the game **fair and tamper-proof**: all scoring on the server, no
  answers in the browser before a response, and Firestore rules that block
  client writes to scored data.
- Provide an **administration panel** for user management, AI variant review,
  gameplay analytics and study results.
- Deliver the same game on **mobile** through an Expo app with touch controls
  and a phone quality preset.
- Make the game **accessible**: subtitles, colour-safe palette, reduced motion,
  text size, remappable keys and keyboard-only menus.
- **Measure learning** with a pre-test/post-test awareness study and a paired
  t-test.

## 1.5.3 Technology stack and justification

| Decision | Why | Alternatives considered |
|---|---|---|
| **Phaser 3 + Enable3D** for the world | The Phase 1 plan named Phaser; Enable3D adds a three.js renderer and ammo.js physics inside Phaser scenes, so the 3D city and the 2D mini-games share one engine, one loop and one input system. Pinned to Phaser 3.90 / three 0.171 because Enable3D does not support Phaser 4. | React Three Fiber (used in early sprints for a backdrop, retired in Phase 6: two engines and two loops); Unity WebGL (large downloads, no shared code with the React app) |
| **React 19** for overlays | HUD, phone, dialogue, debriefs and menus are UI, not game objects; React and Tailwind give accessible, responsive UI quickly. One EventBus and shared Zustand stores connect it to Phaser. | Phaser DOM elements (poor accessibility) |
| **Express API as the only judge** | Scores, stars, meters and unlocks must not be forgeable from the browser. The API checks every answer with the Admin SDK and writes results; Firestore rules deny client writes. | Client-side scoring with rules only (cannot verify answers without exposing them) |
| **Firebase Auth + Firestore** | Managed auth, real-time database, security rules and a local emulator for tests; free tier fits an FYP. | PostgreSQL + custom auth (more operations work) |
| **FastAPI AI service** | Keeps provider keys and prompt logic out of the API; Pydantic validates model output; Python suits the optional ML track. | Calling the LLM from Express (mixes concerns, no Python ML) |
| **Groq via the OpenAI SDK** | Free tier, fast, OpenAI-compatible, so the provider can be switched by configuration. | OpenAI only (paid) |
| **Stored, approved AI variants instead of live generation** | Players never wait for or see unreviewed AI output; answers stay authored; costs stay predictable. | Live generation per encounter (unsafe, slow, unpredictable) |
| **Expo WebView for mobile** | One game build for web and mobile; the native app adds sign-in, lifecycle and a token bridge. | A separate React Native game (double the work) |
| **Synthesised audio** | No files to license, download or compress; volume buses per channel. | CC0 audio packs (licensing records, larger download) |
