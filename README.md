# fyp-f25-cybersecurity-game

FYP-F25 — Cybersecurity Training Game. Players real-world cyber attacks
(phishing, fake banking portals) ko simulated environments mein detect
karke points aur levels kamate hain.

## Architecture

Chaar parts hain:

| Part | Path | Stack | Kaam |
|------|------|-------|------|
| **Web** | `client/fyp-f25-cybersecurity-game/` | React + Vite + Tailwind | Player dashboard, missions, leaderboard, profile, admin panel |
| **Mobile** | `mobile/` | React Native + Expo | Same player experience, mobile screens |
| **Backend** | `server/` | Express + Firebase Admin | Public API — auth, scoring, missions, admin |
| **AI service** | `ai-service/` | Python + FastAPI | Internal AI/ML — scenario generation, validation, chatbot, mastery (ML track) |

**Data ka source of truth Firebase hai** (Firestore + Auth). Web aur mobile
dono Firebase client SDK use karte hain — profile aur leaderboard wahan se aate
hain. Published AI scenarios Express API se aate hain taake answer keys browser
tak na pahunchein.

**Scoring aur domain writes Express API se hote hain.** Client sirf mission
choices bhejta hai; server answer key check karke score, level aur progress
Admin SDK se update karta hai. Firestore rules client ko score, role,
attempts aur progress write karne se rok dete hain. Admin endpoints bhi
server side authorize hote hain (`verifyToken` + `requireAdmin`).

```
Browser ──► React web app ──┬──► Firebase Auth + Firestore (data)
                             └──► Express API :5001 ──► Firebase Admin SDK
                                                  │
                                                  └──► FastAPI AI :8001 ──► OpenAI
```

> The AI service is internal: only the Express API should call it.

## Features

- **Auth** — email/password sign-up, sign-in, logout; `player` aur `admin` roles
- **Missions** — phishing email detection, fake banking portal detection
- **AI scenario bank** — FastAPI generates validated drafts, admins review/edit,
  and only `published` scenarios reach the player content API
- **AI assistant** — contextual hints inside missions; direct answers are
  filtered and OpenAI failures use an offline fallback
- **Score system** — server-authoritative scoring; first completion points
  award karta hai, replay par 0 points, level total score se calculate hota hai
- **Leaderboard** — top players, live Firestore query se
- **Admin panel** — users, platform stats, weekly activity chart, and scenario
  generation/review/publish workflow

## Quick Start

Poori detail ke liye [SETUP_GUIDE.md](./SETUP_GUIDE.md) dekho.

```bash
# 1. Client
cd client/fyp-f25-cybersecurity-game
npm install
npm run dev          # http://localhost:5173

# 2. Server (scoring API + admin panel)
cd server
npm install
cp .env.example .env  # Firebase service account values
npm start            # http://localhost:5001

# 3. AI service (scenario generation + in-game assistant)
cd ai-service
uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python -r requirements-dev.txt -r requirements-ml.txt
cp .env.example .env
.venv/bin/uvicorn app.main:app --reload --port 8001

# 4. Mobile (optional)
cd mobile
npm install
npx expo start
```

## Environment Files

`.env` files git-ignored hain — har developer ko apna banana padega.

| File | Purpose |
|------|---------|
| `client/fyp-f25-cybersecurity-game/.env` | Firebase web config + `VITE_API_BASE_URL` |
| `server/.env` | Port, CORS origin, Firebase Admin service account key |
| `ai-service/.env` | OpenAI key, model, internal API key, allowed origins |

Mobile app ka Firebase config abhi `mobile/src/services/firebase.js` me
hardcoded hai.

## Security Notes

- Players cannot write scores, levels, roles, attempts, or progress directly
  to Firestore. Those writes go through the Express API using the Firebase
  Admin SDK.
- Scenario documents contain answer keys and are denied to all browser clients.
  Players receive a safe projection from `/api/scenarios`; admins manage content
  through `/api/admin/scenarios`.
- The FastAPI service is internal. Express sends the shared `INTERNAL_API_KEY`
  so the AI port can stay private.
- Registration creates a `player` document with zero progress. Admin access
  uses the `admin: true` custom claim, with a Firestore role fallback during
  migration. Set it with `npm run set-admin -- <uid-or-email>`.
- Firestore rules and indexes live in `firebase/`. Deploy them with
  `firebase deploy --only firestore:rules,firestore:indexes`.
- `.env` files git-ignored hain, `.DS_Store` bhi.

Sprint 0 details, API endpoints, and remaining limitations:
[docs/sprint-0.md](./docs/sprint-0.md).

Sprint 1 AI scenario pipeline and assistant:
[docs/sprint-1.md](./docs/sprint-1.md).

## License

MIT — [LICENSE](./LICENSE)
