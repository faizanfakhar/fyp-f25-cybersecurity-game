# FYP-F25 — Complete Setup Guide
## Yeh sab steps order mein karo

---

## STEP 1: Dependencies Install Karo

### Client (React App) ke liye:
```bash
cd client/fyp-f25-cybersecurity-game
npm install
```

### Server (Node.js) ke liye:
> Scoring API aur admin panel dono ke liye zaroori hai — mission attempts
> server side score hote hain.
```bash
cd server
npm install
```

### Mobile (React Native / Expo) ke liye:
```bash
cd mobile
npm install
```

---

## STEP 2: .env Files Banao

### client/fyp-f25-cybersecurity-game/.env  (React app ke liye)
```
VITE_FIREBASE_API_KEY=yahan_apni_key_likho
VITE_FIREBASE_AUTH_DOMAIN=yourproject.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=yourproject-id
VITE_FIREBASE_STORAGE_BUCKET=yourproject.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=1234567890
VITE_FIREBASE_APP_ID=1:xxxx:web:xxxx

# Backend API ka address — port server/.env ke PORT se match hona chahiye
VITE_API_BASE_URL=http://localhost:5001
```

### server/.env  (Backend ke liye)
```
PORT=5001
CLIENT_URL=http://localhost:5173
FIREBASE_PROJECT_ID=yourproject-id
FIREBASE_CLIENT_EMAIL=firebase-adminsdk-xxx@yourproject.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nYOUR KEY HERE\n-----END PRIVATE KEY-----\n"

# Internal AI service (default already localhost:8001)
AI_SERVICE_URL=http://localhost:8001
INTERNAL_API_KEY=change-me
```

### ai-service/.env  (FastAPI AI service ke liye)
```
ENVIRONMENT=development
OPENAI_API_KEY=your_openai_key
OPENAI_MODEL=gpt-4o-mini
INTERNAL_API_KEY=change-me
ALLOWED_ORIGINS=http://localhost:5173
```

`INTERNAL_API_KEY` dono files mein same hona chahiye. OpenAI key na ho to bhi
service deterministic fallback scenarios aur chat replies deti hai.

### Firebase Admin Keys Kahan Se Milengi:
1. Firebase Console kholo
2. Project Settings > Service Accounts
3. "Generate new private key" pe click karo
4. JSON file download hogi — us se values copy karo

---

## STEP 3: Repo Ka Structure Samjho

Sab kuch already repo me maujood hai — kuch copy karne ki zaroorat nahi.

```
fyp-f25-cybersecurity-game/
├── client/fyp-f25-cybersecurity-game/   ← React web app (Vite)
│   └── src/
│       ├── App.jsx                      ← saare routes
│       ├── context/AuthContext.jsx      ← auth + role + user data
│       ├── routes/                      ← ProtectedRoute, AdminRoute
│       ├── pages/auth/                  ← Login, Register
│       ├── pages/player/                ← Dashboard, Missions, Leaderboard, Profile
│       ├── pages/admin/                 ← Admin panel
│       ├── game/scenes/                 ← BankingMission, PhishingMission
│       └── services/                    ← firebase.js, scoreService.js, apiService.js
│
├── server/                              ← Express + Firebase Admin (backend)
│   ├── app.js                           ← middleware + route mounting
│   ├── index.js                         ← server listener
│   ├── content/missions.js              ← server-side answer keys
│   ├── services/                        ← firebaseAdmin, scoring, attempts
│   ├── middleware/                      ← auth, validation, errors
│   └── routes/                          ← user, admin, attempt routes
│
├── firebase/                            ← Firestore rules + indexes
│
└── mobile/                              ← React Native / Expo app
    └── src/
        ├── services/                    ← firebase.js, scoreService.js
        ├── context/AuthContext.js
        ├── navigation/                  ← AppNavigator, TabNavigator
        └── screens/                     ← Login, Register, Dashboard, Missions,
                                           Leaderboard, Profile, mission screens
```

---

## STEP 4: Tailwind CSS (already configured)

Project **Tailwind CSS v4** use karta hai, jo `@tailwindcss/vite` plugin ke
through Vite se wired hai. Is liye na `tailwind.config.js` chahiye, na
`postcss.config.js`, aur na koi `npx tailwindcss init` chalana hai.

Bas yeh ensure karo:

**`vite.config.js`** me plugin present ho:
```js
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
})
```

**`src/index.css`** me v4 ka import ho:
```css
@import "tailwindcss";
```

> ⚠️ Tailwind **v3** syntax (`@tailwind base;` + `tailwind.config.js`) is
> project me nahi chalta — `npx tailwindcss init -p` mat chalao, warna
> build toot jayega.

---

## STEP 5: Servers Chalao

### Client (Terminal 1):
```bash
cd client/fyp-f25-cybersecurity-game
npm run dev
```
App chalegi: http://localhost:5173

### Server (Terminal 2) — scoring API + admin panel:
```bash
cd server
cp .env.example .env   # pehli baar: service account values bharo
npm start
```
API chalegi: http://localhost:5001

### Firestore rules deploy (pehli baar / rules change par):
```bash
firebase deploy --only firestore:rules,firestore:indexes
```

### AI service (Terminal 3) — scenario generation + assistant:
```bash
cd ai-service
uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python -r requirements-dev.txt -r requirements-ml.txt
cp .env.example .env   # OpenAI key + INTERNAL_API_KEY
.venv/bin/uvicorn app.main:app --reload --port 8001
```
AI service internal hai: browser se direct call mat karo. Express
`AI_SERVICE_URL` par call karta hai.

### Mobile (Terminal 4) — optional:
```bash
cd mobile
npx expo start
```

> **Note:** Admin dashboard pehle backend API (`/api/admin/*`) try karta hai.
> Server band ho to Firebase se direct fallback ho jata hai aur navbar par
> "API OFFLINE" badge aa jata hai.

---

## STEP 6: Test Karo

1. http://localhost:5173/register pe jao
2. Naya account banao
3. Firestore Console mein check karo — user document ban gaya?
4. Logout karo
5. Login karo — /dashboard pe aana chahiye
6. Admin access do: `cd server && npm run set-admin -- <uid-or-email>`
7. Admin email se dobara login karo — /admin pe aana chahiye
8. Server chal raha hai to `curl http://localhost:5001/api/health` par
   `{"status":"ok","service":"sentinel-api",...}` dikhna chahiye
9. Mission complete karo — score server API se save hoga, browser console se
   Firestore `users` document mein score manually badalne ki koshish fail honi
   chahiye (rules deployed hone ke baad)
10. Admin panel > Scenarios kholo, ek AI draft generate karo, review karke
    Publish karo. Player API `/api/scenarios` sirf published content dega aur
    answer key fields nahi bhejega.
11. Mission ke andar "Need a hint?" button se AI assistant test karo. Assistant
    direct answer nahi dega; OpenAI na ho to fallback reply aayega.

---

## Common Errors aur Solutions

| Error | Solution |
|-------|----------|
| "Module not found: firebase" | `npm install firebase` client folder mein |
| "Module not found: recharts" | `npm install recharts` client folder mein |
| "Cannot read env variables" | .env file client/fyp-f25-cybersecurity-game/ ki root mein hai? |
| Admin page nahi khul raha | `npm run set-admin -- <uid-or-email>` chalao, phir sign out/in karo |
| CORS error console mein | server/.env mein CLIENT_URL sahi hai? |
| Admin page par "API OFFLINE" | Server nahi chal raha — `cd server && npm start` |
| "Failed to fetch" admin page par | client/.env ka VITE_API_BASE_URL aur server/.env ka PORT match nahi kar rahe |

