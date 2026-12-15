# Sprint 8 — Nexus Corp and City Hospital (Phase 6)

Nexus Corp and City Hospital are playable with scenarios #17–#24. Four new
mini-games are built on the shared mini-game frame. The old corporate and
healthcare missions are retired, and the legacy mission player
(MissionRunner + React Three Fiber) is gone.

## What changed

### Content (`server/content/scenarios/office.js`, `hospital.js`)

| # | Id | Where | Defence | Variants |
|---|---|---|---|---|
| 17 | `office-siem-triage` | analyst console (`office:console`) | M Log Detective, pass 700 | finance ransomware, insider export, VPN takeover |
| 18 | `office-brute-force` | SOC wall (`office:soc-screen`) | M Packet Firewall + SIEM screen, pass 600 | VPN, webmail, remote desktop |
| 19 | `office-tailgating` | secure door (`office:secure-door`) | T, 15 s timer | drive, switches, toner |
| 20 | `office-deepfake-ceo` | office PC (`office:pc`) | T, video call, 15 s timer | Kamran, Sadia, Junaid |
| 21 | `hospital-celebrity-record` | records desk | D (many) + access screen | ward doctor, contractor, visitor |
| 22 | `hospital-ransomware-outbreak` | ward screen | M Network Isolator, pass 600 | reception, lab, admin start |
| 23 | `hospital-pump-firmware` | infusion pumps | M Patch Rush, pass 700 | MediFlow, InfuSafe, CareDrip |
| 24 | `hospital-it-password` | phone call (20 s after entering) | T, 15 s timer | Bilal, Sana, Umer |

- #17 and #21 reuse the retired corporate SIEM items and healthcare items 4/7/10.
- Each variant of #17 has a trap line: a control that worked (a blocked scan, a login blocked by MFA).
- Fix ids in #23 are neutral (`unplug-pumps`, `password-sticker`). A test fails if a public payload says `decoy`, `trap`, `wrong` or `fake`.
- `missions.js`: `corporate` and `healthcare` are `retired: true`, so the catalogue is empty.
- `badges.js`: `full_clearance` requires a non-empty catalogue. It was awarded to everyone once the catalogue was empty.

### Server

- Schema (`scenarioSchema.js`):
  - Screen kinds `siem` and `access`.
  - `caller.video`.
  - M defences may carry a `screen`.
  - `hunt.kind: "logs"`, with every rendered log line checked for 5 `|` parts.
  - New `match` block for Patch Rush: unique ids, known fixes, at least as many fixes as flaws.
  - `SERVER_SCORED` maps the games whose result the server scores itself.
- `encounterRules.js`:
  - `scoreMatch` computes (right − ½ wrong) ÷ flaws × 1000; the last pair for a flaw wins.
  - `publicDefence` sends flaws without `fix`/`why` and fixes sorted by id.
  - The debrief reveals each flaw's correct fix and why.
- `minigames.js`: limits for the four new games (max 1000, 6–150 s, ≤ 300 events).
- Route: `POST /api/encounters/:id/minigame` accepts `pairs` (≤ 12).

### Client

- **Mini-game frame** (`MiniGameScene.js`):
  - A how-to card the first time each game opens. It auto-closes after 15 s, can be reopened with "?" and is remembered in `localStorage`.
  - Synthesised sound effects (`sfx.js`, follows the volume setting).
  - Keyboard bindings through `window` keydown (`keys.js`), because Phaser's keyboard plugin is off in this game.
  - Enter continues from the result card.
- **Log Detective** (reading): SIEM table in time order.
  - Tap a line to mark it 🚩; tap a source or user to highlight its whole chain.
  - Hard hides the severity column. Timer: 120 / 90 / 60 s.
  - Marks are scored on the server.
- **Packet Firewall** (arcade): packets slide toward the gate; Block or Allow (← / →, A / D).
  - Rules on screen, instant feedback, streaks, red alarm flash.
  - 20 / 28 / 36 packets at increasing speed, 1–3 rules.
- **Network Isolator** (strategy): hospital network map; cut links before the infection spreads each turn.
  - Lose a gold-ringed critical system and you lose.
  - Turns: 3 cuts / 15 s, 2 / 10 s, then 2 / 7 s with a one-hop head start.
  - The first turn doubles as time to read the map.
  - Every start is winnable at every level; a brute-force solver checked this, and its plans are in the tests.
- **Patch Rush** (drag and drop): drag a fix onto each flaw, or tap a fix and then a flaw, or use ↑ / ↓ and the digit keys.
  - 120 / 80 / 50 s; on Hard, drops are final.
  - Pairs are scored on the server.
- Staging (`InteriorScene` `stageCustom` / `stageFollower`, `layouts.js`):
  - Office:
    - SIEM alert over the analyst console.
    - Red alarm lamps and a red wash flashing over the SOC wall.
    - A delivery rider with a parcel who follows the player at 1.4 m (`followStep` in `systems/npc.js`).
    - A ringing PC call.
  - Hospital:
    - A records request.
    - Four bedside screens and the ward screen turning red one by one, with the last ones flickering.
    - Status labels on the infusion pumps.
- Deepfake video call (`DialogueOverlay`): a flat cartoon avatar. Its red flags are deliberate glitches:
  - The mouth starts late and stops late.
  - It never blinks.
  - The edges blur and jump every few seconds.
  - Scan lines and a "poor connection" tag.
- `MiniGamePanel` shows an optional screen before the game. `DebriefCard` shows Patch Rush pairs and readable log lines.
- **Retired:**
  - `MissionRunner.jsx`, `src/game/legacy-stage/`, `@react-three/fiber`, `@react-three/drei`, and the unused mission/attempt API helpers.
  - `/mission/:id` and `/world/:id` redirect to `/missions`.
  - The Missions page and the dashboard now show CyberCity location progress (`LocationProgress.jsx`, from `GET /api/world/state`).
  - `AIChatWidget.jsx` is kept, unused, for Cyber Buddy (Phase 8).

### Bundle size (`vite build`, `dist/assets/*.js`)

| | Before (Phase 5) | After (Phase 6) | Change |
|---|---|---|---|
| Total JS, raw | 3,862,336 B | 3,682,621 B | −179,715 B (−4.7%) |
| Total JS, gzip | 1,077,305 B | 1,020,270 B | −57,035 B (−5.3%) |
| MissionRunner chunk | 211.3 kB (67.2 kB gzip) | — | removed |
| Entry chunk (`index`) | 856.0 kB | 851.0 kB | −5 kB |

three.js no longer has its own chunk: with R3F gone, only the game uses it,
so it now sits inside the `createGame` chunk. That chunk is 1,096 kB, which
already includes the four new mini-games. `dist/lib/ammo` (physics, copied
as-is) is not counted, as before.

## Tests

- Server: 100 tests (`npm test`). New tests cover:
  - Office and hospital content.
  - The schema errors for log lines and `match`.
  - `scoreMatch`.
  - Patch Rush and Log Detective end to end through `worldService`.
  - The office → hospital → plant unlocks.
  - No answers in public payloads, and neutral fix ids.
  - The empty catalogue and the `full_clearance` fix.
- Client: 146 tests (`npx vitest run`).
  - `workplaceGames.test.js` covers the rules of all four games: seeded rounds, scoring, win ≥ 600 / lose < 600, the solver's plans, and Hard's head start.
  - It also covers the how-to memory, key codes and sounds.
  - `world.test.js` adds the follower NPC maths.
- Lint clean (the old legacy-stage warnings left with the folder). Build passes. CI already runs both suites.

## How to run

```bash
cd server && npm run dev                                   # http://localhost:5001
cd client/fyp-f25-cybersecurity-game && npm run dev        # http://localhost:5173/play
```

## Playthrough checklist

Desktop Chrome, account with SecureBank secured. Checked against the real API and Firestore.

Mini-games (launched in `/play`, real scenario payloads):
- [x] Packet Firewall, Normal:
  - The how-to card counts down and closes itself; the `2` key starts.
  - Cards fade in inside the lane.
  - A full round gives "Attack held off" 882/1000 (25/28). Enter continues and the result is emitted.
- [x] Log Detective, Hard:
  - No severity column; rows in time order.
  - Clicking a row marks 🚩; clicking `45.83.12.9` highlights its chain; ↓ + Space marks.
  - Enter escalates and sends `picks`.
- [x] Patch Rush, Easy:
  - Mouse drag, tap-then-tap and ↓ + digit key all place fixes.
  - Submit sends `pairs`.
- [x] Network Isolator, Normal from the lab: the winning plan gives "Outbreak contained" 891.
- [x] Network Isolator, Hard from admin: one-hop head start, and the map fits the frame.
- [x] Packet Firewall Hard: 36 packets, 3 rules; a bot acting only near the gate scored 36/36 (1000), so the speed is fair.
- [x] Packet Firewall Easy: 20 packets, 1 rule; allowing everything ends "The firewall was overrun" at 465 (< 600).
- [x] Log Detective Easy (120 s, severity shown) and Normal (90 s, severity shown, fits a phone screen).
- [x] Patch Rush Normal (fits a phone screen) and Hard: the first drop is final (no unplacing, no overwriting).
- [x] Network Isolator Easy: 3 cuts, 30 s first turn; doing nothing loses.

Staging:
- [x] Office: SIEM alert over the console, the alarm sign, and the lamps flashing on and off.
- [x] Office: the delivery tailgater walks from the secure door and stops 1.4 m from the player.
- [x] Hospital: the five screens turn red in sequence (the last flickers); pump status labels show.
- [x] #20 video call in the dialogue panel: avatar, LIVE and "poor connection" tags, scan lines, the mouth lagging the words.

Scenarios, played through the API from the signed-in browser (begin → respond / mini-game):
- [x] #17–#20 each to **breach** (meters fall), then each to **blocked**. The last block unlocks City Hospital.
- [x] #21–#24 each to **breach**, then **blocked**. The last block unlocks the Power Plant.
- [x] Knockout: a breach at Security 0 restores the meters to 50 and queues the same scenario to replay next (#22, then #23).
- [x] #18 sends the SIEM screen; #20 sends `video: true`; #21 sends the access screen; the #23 debrief has `match`.
- [ ] Walking to each staged object and pressing E in the 3D world. The automated browser can't take pointer lock; staging and the panels were checked by driving the stores.

Pages:
- [x] Dashboard: "Your CyberCity progress" list; no old missions.
- [x] Missions: seven locations with progress bars, Secured badges and "Secure … first" locks.
- [x] `/world/phishing` redirects to Missions.
- [x] Profile loads.
- [x] Leaderboard: fixed (see below); shows the top players with your row highlighted.
- [x] `/admin` sends a non-admin back to the dashboard.
- [ ] Admin dashboard with an admin account.
- [x] Phone-sized window (844×390): Patch Rush and Log Detective fit and are tappable. Fixed: the HUD meters, the location banner and the phone button covered the top of the mini-game; they now hide while a mini-game is open.

## API changes

- `POST /api/encounters/:id/begin`:
  - May include `defence.screen` on M defences (`siem`, `access` kinds).
  - May include `defence.match` (flaws without answers, fixes sorted by id).
  - May include `defence.caller.video`.
  - `hunt.kind` may be `logs`.
- `POST /api/encounters/:id/minigame` accepts `pairs: [{ flaw, fix }]`, required for Patch Rush. The client's score is ignored for Patch Rush and Log Detective.
- Results: `debrief.reveal.match` (`right`, `wrong`, `score`, and per flaw the chosen fix, the correct fix and why). `reveal.hunt.kind`.
- `GET /api/missions` returns an empty list: every mission is retired.

## Known issues

- Retired missions can still be started directly through `POST /api/attempts`. The history test relies on this; the client no longer links to them.
- Leaderboard (fixed after the first write-up): the page listed `users` from the browser and showed nothing. It now uses `GET /api/leaderboard`, which returns only rank, name, level, score and attacks stopped. Firestore still lets signed-in players list `users` because the mobile leaderboard reads it; tighten that rule to `isAdmin()` when mobile moves to the API (Phase 9).
- "Missions completed" on the dashboard and profile counts only old missions, not CyberCity scenarios (the leaderboard counts both as "attacks stopped").
- The Packet Firewall timer still allows for 700 px of travel; cards now start inside the lane, so the timer is generous.
- The tailgater has no collision; it can stand inside a desk if the player walks along one.
- The Power Plant is unlocked but has no scenarios until Phase 7 ("Coming soon").
