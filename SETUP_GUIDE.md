# CyberCity — Setup and Deployment Guide

Everything needed to run CyberCity on a laptop, test it, put it on a phone, and
deploy the release. Commands are run from the repository root unless a folder is
named.

**Requirements:** Node 22, npm 10, Python 3.12 with [uv](https://docs.astral.sh/uv/)
(AI service), Java 21+ (only for the end-to-end tests' Firebase emulators), a
Firebase project, and optionally a free [Groq](https://console.groq.com/keys) key.

---

## 1. Firebase project (once)

1. Create a project at https://console.firebase.google.com.
2. **Authentication → Sign-in method → Email/Password**: enable.
3. **Firestore Database → Create database** (production mode).
4. **Project settings → Your apps → Web app**: register one and copy its config
   (for the client `.env.local`).
5. **Project settings → Service accounts → Generate new private key**: a JSON
   file for the API. **Never commit it.** Copy `project_id`, `client_email` and
   `private_key` into `server/.env`, then delete the file.
6. Deploy the rules and indexes:
   ```bash
   npx firebase-tools login
   npx firebase-tools use --add            # pick the project
   npx firebase-tools deploy --only firestore:rules,firestore:indexes
   ```

## 2. Environment files

Each part has an `.env.example`. Copy it and fill it in; none of the real files
are committed.

| File | From | Key values |
|---|---|---|
| `client/fyp-f25-cybersecurity-game/.env.local` | `.env.example` | `VITE_FIREBASE_*` (web app config), `VITE_API_BASE_URL=http://localhost:5001` |
| `server/.env` | `.env.example` | `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` (keep the `\n`s, in quotes), `CLIENT_URL`, `INTERNAL_API_KEY` |
| `ai-service/.env` | `.env.example` | `AI_PROVIDER=groq`, `GROQ_API_KEY`, the same `INTERNAL_API_KEY` as the server |
| `mobile/.env` | `.env.example` | leave empty in development; `EXPO_PUBLIC_GAME_URL` / `EXPO_PUBLIC_API_BASE_URL` for a release build |

Without an AI key the game still works: Cyber Buddy and debrief tips use stored
fallback tips, and variant generation is unavailable.

## 3. Run locally

```bash
# Terminal 1 — API on :5001
cd server && npm install && npm run dev

# Terminal 2 — web game on :5173
cd client/fyp-f25-cybersecurity-game && npm install && npm run dev

# Terminal 3 (optional) — AI service on :8001
cd ai-service
uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python -r requirements-dev.txt -r requirements-ml.txt
.venv/bin/uvicorn app.main:app --reload --port 8001
```

Open http://localhost:5173, register, and choose **Enter CyberCity**.

**Make yourself an admin** (for the admin panel at `/admin`):

```bash
cd server && npm run set-admin -- you@example.com   # then sign out and in again
```

**Jump ahead for testing or a demo** (replaces that account's CyberCity progress;
never use it on a study participant):

```bash
cd server && npm run demo-world -- demo@example.com plant --yes   # Home → Hospital done, Power Plant open
```

## 4. Tests

```bash
cd client/fyp-f25-cybersecurity-game && npm run lint && npm test && npm run build
cd server && npm test
cd ai-service && .venv/bin/ruff check . && .venv/bin/python -m pytest
cd mobile && npm run lint && npm test
cd e2e && npm install && npx playwright install chromium && npm test
```

The end-to-end suite needs **no Firebase project**: `npm test` starts the Auth and
Firestore emulators (project `demo-cybercity`), then the API on :5101 and Vite on
:5174 pointed at them, and runs Playwright. It needs Java 21+. CI runs all of the
above on every push and pull request.

## 5. On a phone (Expo Go)

1. Install **Expo Go** from the Play Store / App Store.
2. Phone and laptop on the same Wi-Fi (or the phone's hotspot).
3. Add the laptop's address to the API's allowed origins in `server/.env`:
   `CLIENT_URL=http://localhost:5173,http://<laptop-ip>:5173` (`ipconfig getifaddr en0` on a Mac).
4. Run the API, then the game with `npm run dev -- --host`, then
   `cd mobile && npm install && npx expo start`, and scan the QR code.

A stand-alone APK (`eas build -p android --profile preview`) needs the hosted
**https** URLs below: Android blocks plain `http` in release builds.

## 6. Deploying the release

The client goes to **Firebase Hosting**; the API and the AI service go to
**Render** (free tier). Order matters because each part needs the others' URLs.

### 6.1 API and AI service on Render

1. Push the repository to GitHub.
2. Render → **New → Blueprint** → select the repository. `render.yaml` creates
   `cybercity-api` (Node) and `cybercity-ai` (Python).
3. Fill in the secrets Render asks for:
   - `cybercity-api`: `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`,
     `FIREBASE_PRIVATE_KEY` (paste the key with real line breaks or `\n`s),
     `CLIENT_URL` (the Hosting URL from 6.2, e.g. `https://<project-id>.web.app`),
     `AI_SERVICE_URL` (the `cybercity-ai` URL once it is live).
   - `cybercity-ai`: `GROQ_API_KEY`, `ALLOWED_ORIGINS` (the API's URL).
     `INTERNAL_API_KEY` is generated once and shared by both services.
4. Check `https://cybercity-api.onrender.com/api/health` returns `{"status":"ok"}`.

Free Render services sleep after about 15 minutes idle; the first request then
takes up to a minute. The game shows "server unreachable" with a Retry button in
that case. Open `/api/health` a minute before a demo to wake it.

### 6.2 Web client on Firebase Hosting

```bash
cd client/fyp-f25-cybersecurity-game
# .env.production.local: the same VITE_FIREBASE_* values, and
#   VITE_API_BASE_URL=https://cybercity-api.onrender.com
npm run build
cd ../..
npx firebase-tools deploy --only hosting
```

`firebase.json` serves `dist/`, rewrites every route to `index.html` (so `/play`
and `/admin` work on reload), caches hashed assets for a year and adds basic
security headers. Then add the Hosting domain to **Authentication → Settings →
Authorized domains** if it is not there.

### 6.3 Mobile app

Set `EXPO_PUBLIC_GAME_URL=https://<project-id>.web.app/play` and
`EXPO_PUBLIC_API_BASE_URL=https://cybercity-api.onrender.com` in `mobile/.env`,
add the Hosting origin to the API's `CLIENT_URL`, then build with EAS
(`npm i -g eas-cli && eas login && eas build:configure`, add a `preview` profile
with `"android": { "buildType": "apk" }`, `eas build -p android --profile preview`).

### 6.4 Release checklist

- [ ] All tests green in CI on `main`
- [ ] `firebase deploy --only firestore:rules,firestore:indexes,hosting`
- [ ] `/api/health` OK; sign-in, `/play`, `/admin` work on the Hosting URL
- [ ] Study settings at their defaults (`STUDY_POST_MIN_MINUTES=30`, `STUDY_POST_MIN_ATTACKS=3`)
- [ ] `git tag -a v1.0.0 -m "CyberCity 1.0.0" && git push origin v1.0.0`

## 7. Common problems

| Symptom | Fix |
|---|---|
| "Can't reach the CyberCity server" | API not running, wrong `VITE_API_BASE_URL`, or a sleeping Render instance (wait, then Retry) |
| CORS error in the console | add the page's exact origin to `CLIENT_URL` (comma-separated) and restart the API |
| `Error: Failed to parse private key` | `FIREBASE_PRIVATE_KEY` must keep its `-----BEGIN…` lines and `\n`s, in double quotes |
| Admin panel says access denied | run `npm run set-admin`, then sign out and in again (the claim is in a new token) |
| Black screen in the game | the browser needs WebGL 2 and WebAssembly; try a current Chrome, Edge or Firefox |
| e2e: "Java version before 25" | firebase-tools is pinned to 15.x in `e2e/`, which runs on Java 21; do not upgrade it to 16 |
| Phone can't load the game | same Wi-Fi, Vite started with `--host`, laptop IP in `CLIENT_URL` |
