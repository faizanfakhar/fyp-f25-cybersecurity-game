# Sprint 11 — Mobile app and admin analytics (Phase 9)

The Expo app now plays the same CyberCity web build in a landscape WebView, with touch controls and a phone quality preset. The old client-scored mission screens are gone. Admins get server-side analytics of the new gameplay data.

## What changed

### Server (commit `8808aff`, fix in `a86e6af`)

- **`GET /api/admin/analytics`** (`routes/adminAnalyticsRoutes.js`, admin only). It reads finished encounters, users and purchases with field masks, and returns only aggregates from `services/analytics.js`:
  - success rate per scenario and per attack type (blocked / contained / breach);
  - average time to detect (begin → verdict, blocked attacks only);
  - a location completion funnel (reached vs. all required attacks blocked);
  - the most-missed red flags (Investigation and Red-Flag Hunt evidence not flagged);
  - mini-game score distribution in buckets of 100, with pass rate and average;
  - upgrades owned now and bought within the dates;
  - a web / mobile platform split.
- **Filters**: `from` and `to` (`YYYY-MM-DD`, whole UTC days) and `group`, one of `all | players | admins | ngplus | mobile | web`. They are validated with Zod; unknown keys give a 400.
- **Read cap**: at most 5,000 encounters and 5,000 purchases are read per request. `truncated: true` tells the page when the encounter cap was hit; it is counted on the documents read, before the `status` filter.
- **Indexes**: encounters are selected with one range on `completedAt`. Armed and active encounters hold `null` there, so the automatic single-field index is enough and the composite `status + completedAt` index was dropped.
- **Purchase log**: `shopService` writes `purchases/{id}` (`uid`, `upgradeId`, `price`, `at`) so purchases can be counted by date.
- **Encounters record a platform**: `web` or `mobile`, taken from the `X-Client-Platform` header.
- **Firestore rules**: listing `users` is admin-only now that both leaderboards use `GET /api/leaderboard`.

### Web client (commits `31819fc`, `a86e6af`)

- **Native bridge** (`services/nativeBridge/`):
  - a ready/nonce handshake with the Expo app; messages are accepted only from the native bridge and validated in `protocol.js`;
  - the Firebase ID token is kept in memory and never put in the URL; the game asks for a fresh one before it expires or after a 401;
  - pause, resume and back commands from the app;
  - fps, draw calls, triangles, scene and quality sent back to the app.
- **`AuthContext`** signs in from the bridge inside the WebView. **`apiService`** sends `X-Client-Platform: mobile` there.
- **Touch controls** (`game/ui/TouchControls.jsx`, `player/touchInput.js`). They show on touch devices, inside the app, or with `?touch=1`:
  - a virtual joystick bottom-left;
  - camera drag on the right half;
  - a context action button (Inspect, Talk, Use);
  - jump, pause and phone buttons;
  - no pointer lock on touch.
- **Phone quality preset** (`engine/quality.js`, `engine/device.js`), chosen automatically in the WebView: no shadows, pixel ratio capped at 1.5, 3 NPCs, 256 px model textures and a 70 m draw distance.
- **Small screens**: the phone home grid fits a 360 px tall screen. The HUD, phone, dialogue and debrief overlays were laid out for 360×780 and 412×915 landscape.
- **Admin → Analytics** (`pages/admin/AdminAnalytics.jsx`, Recharts):
  - five tiles: attacks finished, blocked, average time to detect, players in the group, share played in the app;
  - success by attack type and by scenario, time to detect, location funnel, mini-game score histogram (with a game picker), most-missed red flags and upgrades;
  - every chart has a hover tooltip and a Table toggle;
  - date-range and group filters, "All time", and a banner when the read cap was hit.

### Mobile app (`mobile/`, commit `aad9fce`)

- **`GameScreen`** loads `EXPO_PUBLIC_GAME_URL` full screen in landscape (`expo-screen-orientation`, `react-native-webview`):
  - native loading, error and retry states;
  - only the game's own origin may load in the WebView;
  - in development the URL defaults to the Metro host's Vite server (`http://<dev-ip>:5173/play`).
- **Token handoff** (`src/bridge/protocol.js`): after the page's ready/nonce message the app posts the current ID token, sends a fresh one on request and when Firebase refreshes it.
- **Lifecycle**: going to the background pauses the game, coming back resumes it. The Android back button goes to the game first (close the phone or overlay), then leaves.
- **fps logging**: every sample is logged to Metro (`[game] 42 fps · 96 calls · …`), plus a session summary when leaving the game.
- **Tabs**: the Play tab opens the game. Dashboard and Profile read `GET /api/world/state`; Leaderboard reads `GET /api/leaderboard`.
- **Deleted**: `PhishingMissionScreen`, `BankingMissionScreen`, `CorporateMissionScreen`, `HealthcareMissionScreen`, `MissionsScreen` and `services/scoreService.js`. The app no longer scores anything.
- **Scripts**: `npm run lint` (oxlint), `npm test` (`node --test`), `npm run build` (`expo export` for Android).

### CI (commit `977305d`)

- A new **Mobile app** job runs `npm ci`, lint, tests and the Android export.

## Tests

| Suite | Count | New |
|---|---|---|
| server (`node --test`) | 158 | 11 in `analytics.test.js` (each aggregate, groups and date range, red flags inside the final event, no player ids or answers in the payload, filter validation, platform on encounters, purchase rows) |
| client (vitest) | 210 | 23 in `game/__tests__/mobile.test.js` (bridge message validation and nonce, token handoff, refresh before expiry and after a 401, joystick maths, when the touch UI shows, phone preset and texture cap, Android back, dev API host) |
| mobile (`node --test`) | 8 | `src/bridge/protocol.test.js` (message validation and nonce, stats sanitising, message format matching the web side, origin check, fps summary) |
| ai-service (pytest) | 46 | no change |

`npm run lint` is clean for client and mobile. `vite build` and `expo export --platform android` pass.

## How to run

```bash
cd server && npm run dev                                  # :5001
cd client/fyp-f25-cybersecurity-game && npm run dev -- --host   # :5173, reachable from the phone
cd mobile && npm install && npx expo start                # scan the QR code with Expo Go
```

The phone and the computer must be on the same Wi-Fi. With `mobile/.env` empty, the app finds Vite and the API on the Metro host by itself. For a hosted build, set `EXPO_PUBLIC_GAME_URL` (the `/play` route) and `EXPO_PUBLIC_API_BASE_URL`.

Admin → Analytics needs an admin account (`npm run set-admin -- <uid-or-email>` in `server/`).

Deploy the index change: `firebase deploy --only firestore:indexes` (it removes the unused composite index).

### Installing on a phone for the demo

1. **Expo Go (quickest)**: install Expo Go from the Play Store, run the three commands above, and scan the QR code. `react-native-webview` and `expo-screen-orientation` are both in Expo Go, so no native build is needed.
2. **Stand-alone APK**: `npm i -g eas-cli`, `eas login`, then `eas build:configure` and add a `preview` profile with `"android": { "buildType": "apk" }` to `eas.json`. Run `eas build -p android --profile preview` and install the APK from the link. A release APK needs **https** game and API URLs: Android blocks plain `http` in release builds.

## Measured performance — TO FILL IN on the test phone

The numbers come from the Metro log (`[game] … fps` lines and the session summary when leaving the game). Walk the same route on each row for about 60 s.

| Phone (model, Android version) | Scene | Quality | Avg fps | Min fps | Draw calls | Triangles |
|---|---|---|---|---|---|---|
| _e.g. mid-range Android_ | City street | phone | _todo_ | _todo_ | _todo_ | _todo_ |
| | Home interior | phone | | | | |
| | Nexus Corp interior | phone | | | | |
| | Power Plant interior | phone | | | | |
| | Mini-game (Packet Firewall) | phone | | | | |

Target: 30 fps on a mid-range Android phone in landscape, under 150 draw calls and 300k triangles.

## Screenshots — TO ADD

Save them to `docs/img/sprint-11/` and link them here:

- Admin → Analytics, all time, Everyone (tiles and the attack-type charts);
- the scenario chart with the Table view;
- the funnel and the mini-game histogram;
- the game in the app in landscape, with the touch controls showing.

## Device checklist — TO TICK on a real phone

- [ ] Sign-in in the app → the game opens signed in, with no second login
- [ ] Leave the app idle for over an hour, come back → API calls still work (token refresh)
- [ ] Home button → game paused; reopen → resumed
- [ ] Android back closes the phone or overlay first, then leaves the game
- [ ] Joystick, look drag, context button, jump and phone all work
- [ ] Every mini-game is playable with touch (Router Setup, Password Forge, Red-Flag Hunt, Log Detective, Packet Firewall, Network Isolator, Patch Rush, Ransomware Recovery, Segment the Plant)
- [ ] HUD, phone, dialogue and debrief fit 360×780 and 412×915 landscape
- [ ] An attack finished in the app shows under "Played in the mobile app" in Analytics

## API changes

| Method | Path | Notes |
|---|---|---|
| GET | `/api/admin/analytics` | `?from=YYYY-MM-DD&to=YYYY-MM-DD&group=all\|players\|admins\|ngplus\|mobile\|web` → `{ filters, totals, byScenario, byAttackType, funnel, redFlags, miniGames, upgrades, platforms, truncated, generatedAt }`. Admin only. 400 on bad filters. |
| (header) | `X-Client-Platform: mobile` | Optional on world calls. It sets `platform` on new encounters (default `web`). |

New Firestore collection `purchases`, written by the Admin SDK only and covered by default-deny.

## Known issues

- Analytics reads up to 5,000 encounters per request and aggregates in memory. Past that, narrow the dates, or move to pre-aggregated daily counters.
- The `admins`, `players` and `ngplus` groups use the user's role and flags *now*, not when the attack was played.
- The funnel and "owned" upgrades come from the current `worldState`, so the date range does not change them.
- fps and device checks above are still to be measured on a real phone.
- The dev setup uses `http`, which works in Expo Go but not in a release APK (see "Installing on a phone").
- Carried over: how-to cards per device, Network Isolator pacing on small screens.
