# fyp-f25-cybersecurity-game

FYP-F25 — Cybersecurity Training Game. Players real-world cyber attacks
(phishing, fake banking portals) ko simulated environments mein detect
karke points aur levels kamate hain.

## Architecture

Teen parts hain:

| Part | Path | Stack | Kaam |
|------|------|-------|------|
| **Web** | `client/fyp-f25-cybersecurity-game/` | React + Vite + Tailwind | Player dashboard, missions, leaderboard, profile, admin panel |
| **Mobile** | `mobile/` | React Native + Expo | Same player experience, mobile screens |
| **Backend** | `server/` | Express + Firebase Admin | Admin panel ka API — server-side authorization ke saath |

**Data ka source of truth Firebase hai** (Firestore + Auth). Web aur mobile
dono Firebase client SDK use karte hain — leaderboard, missions, profile aur
scores sab wahan se aate hain.

Server sirf **admin panel** ke liye hai. Uska kaam hai Firebase ID token
verify karke admin role check karna, phir users list aur platform stats
dena. Ye authorization server side hota hai, sirf React route guard par
nahi.

```
Browser ──► React web app ──┬──► Firebase Auth + Firestore (data)
                             └──► Express API :5001 ──► Firebase Admin SDK
                                                  (admin-only data)
```

## Features

- **Auth** — email/password sign-up, sign-in, logout; `player` aur `admin` roles
- **Missions** — phishing email detection, fake banking portal detection
- **Score system** — har mission ka score Firestore me save hota hai, level
  total score se calculate hota hai
- **Leaderboard** — top players, live Firestore query se
- **Admin panel** — users list, platform stats, weekly activity chart

## Quick Start

Poori detail ke liye [SETUP_GUIDE.md](./SETUP_GUIDE.md) dekho.

```bash
# 1. Client
cd client/fyp-f25-cybersecurity-game
npm install
npm run dev          # http://localhost:5173

# 2. Server (admin panel ke liye)
cd server
npm install
npm start            # http://localhost:5001

# 3. Mobile (optional)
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

Mobile app ka Firebase config abhi `mobile/src/services/firebase.js` me
hardcoded hai.

## Security Notes

- Admin role kabhi client side set nahi hota — registration hamesha
  `role: "player"` likhta hai, admin role manually Firestore Console se
  set hota hai.
- Admin API ka access server side authorize hota hai (`verifyToken` +
  `requireAdmin` middleware).
- `.env` files git-ignored hain, `.DS_Store` bhi.

**Jaani-boojh kar chhoda gaya:** score abhi bhi client-side calculate hota
hai, matlab technically ek user apna score manually update kar sakta hai.
Cheat-proof scoring ke liye score calculation server side (ya Firebase
Cloud Functions me) move karna hoga. Ye future work ke liye noted hai.

## License

MIT — [LICENSE](./LICENSE)
