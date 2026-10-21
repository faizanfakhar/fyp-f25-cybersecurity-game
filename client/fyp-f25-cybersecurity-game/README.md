# fyp-f25-cybersecurity-game — Web Client

React + Vite frontend for the FYP-F25 Cybersecurity Game. Runs on port `5173`.

> Full project docs (architecture, setup, env vars) live in the
> [root README](../../README.md) and [SETUP_GUIDE.md](../../SETUP_GUIDE.md).

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build -> dist/
npm run lint     # oxlint
```

## Where things live

| Path | Kaam |
|---|---|
| `src/App.jsx` | Saare routes yahan define hain |
| `src/context/AuthContext.jsx` | Firebase Auth + Firestore user doc ka `role`, `userData`, `loading` |
| `src/routes/` | `ProtectedRoute` (login zaroori) aur `AdminRoute` (sirf admin) |
| `src/pages/auth/` | Login aur Register pages |
| `src/pages/player/` | Dashboard, Missions, Leaderboard, Profile |
| `src/pages/admin/` | Admin panel (users list + stats) |
| `src/game/scenes/` | Game missions — `BankingMission`, `PhishingMission` |
| `src/services/firebase.js` | Firebase app init (web SDK) |
| `src/services/scoreService.js` | Mission score ko Firestore me save karta hai |
| `src/services/apiService.js` | Express backend ka client (admin panel use karta hai) |

## Env

`.env` file `client/fyp-f25-cybersecurity-game/` me honi chahiye:

```
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
VITE_API_BASE_URL=http://localhost:5001
```

`.env` git me commit nahi hota — `.env.example` se copy karke banao.

## Notes

- Firestore security rules: users sirf apna document read/write kar sakte hain,
  admin sab kuch. `isAdmin` field `users/{uid}` me hona chahiye.
- Scoring abhi bhi client-authoritative hai — score save hone se pehle server
  verify nahi karta, is liye cheating possible hai. Agle phase me score
  submission server-side validate kiya jayega.
