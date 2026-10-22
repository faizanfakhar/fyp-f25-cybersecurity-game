# Sprint 0 — Server-authoritative foundation

This sprint moves scoring and domain writes behind the Express API and locks
the Firestore client so players cannot edit their own score, level, role, or
mission progress.

## What changed

- `server/app.js` is now the Express application; `server/index.js` only starts
  the listener. Helmet, CORS, JSON limits, rate limiting, 404, and error
  handling are enabled.
- New attempt API:
  - `POST /api/attempts` — start a mission attempt
  - `POST /api/attempts/:attemptId/responses` — submit one scenario choice
  - `POST /api/attempts/:attemptId/submit` — finalize and update the profile
- Mission answer keys live in `server/content/missions.js`. The client receives
  correctness and explanations only after submitting a choice.
- Scoring and level thresholds live in `server/services/scoring.js` and have
  unit tests in `server/test/scoring.test.js`.
- First completion awards points and increments `missionsCompleted`; replays
  award `0` and do not increment it. `completedMissionIds` tracks this.
- Phishing and banking missions now use the API instead of writing scores from
  the browser.
- Admin checks prefer the `admin: true` custom claim, with a Firestore role
  fallback during migration.
- Firestore rules deny client writes to `users` score/role fields, attempts,
  progress, and content collections. Registration can still create the initial
  player document.
- The admin weekly chart and the player/missions/profile stat cards now use
  real data instead of hard-coded sample values.

## Deploy Firestore rules and indexes

Requires the Firebase CLI and a logged-in project:

```bash
firebase deploy --only firestore:rules,firestore:indexes
```

The rules live in `firebase/firestore.rules`; indexes live in
`firebase/firestore.indexes.json`.

## Grant admin access

```bash
cd server
npm run set-admin -- <uid-or-email>
```

The user must sign out and back in (or force-refresh their ID token) before the
`admin: true` claim appears in the token.

## Environment

Copy `server/.env.example` to `server/.env` and fill in the Firebase service
account values. Never commit `.env`.

## Verification

```bash
# API
cd server
npm test

# Web
cd client/fyp-f25-cybersecurity-game
npm run lint
npm run build

# AI service
cd ai-service
.venv/bin/ruff check .
.venv/bin/python -m pytest
```

## Current limitations / next sprint

- The leaderboard still lists `users` documents to signed-in players. Add a
  dedicated public `leaderboard` projection before exposing this beyond the FYP.
- Mission display content is still bundled in the client. Move published
  scenarios to Firestore/content packs and render them from the API.
- Attempts are recorded but there is no resume UI yet; a page refresh starts a
  new attempt. Only the first completed attempt for a mission awards points.
- Code splitting for the web bundle is deferred; the current build is one large
  chunk.
