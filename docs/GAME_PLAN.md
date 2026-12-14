# CyberCity — Game Plan

Single source of truth for the CyberCity build (FYP F25-32, BSSE, The
University of Lahore). Later phases read this file instead of retyping the
design. Change it deliberately and note the change in that phase's sprint note.

## 1. Vision

A single-player, third-person 3D open world. The player lives in a small city,
goes about everyday tasks (set up a router, buy coffee, check email, pay rent,
work a shift) and is hit by realistic cyber attacks along the way. Spotting the
warning signs and defending correctly blocks the attack; mistakes cost
Security Health, money and privacy. Every encounter ends with a short debrief.

Teaching goal: measurable improvement in cybersecurity awareness (pre/post
quiz in Phase 10). Content teaches recognition and defence only — never working
attack instructions.

## 2. Technical architecture

| Concern | Decision |
|---|---|
| Gameplay engine | Phaser **3.90.0** + `@enable3d/phaser-extension` **0.26.1** (three.js **0.171.0**, ammo.js). All gameplay: 3D world as `Scene3D` scenes, 2D mini-games as normal Phaser scenes launched on top. Exact pins; Enable3D does not support Phaser 4. |
| App shell | React: auth, dashboard, leaderboard, profile, admin panel |
| Overlays | React, text-heavy: HUD meters, in-game phone, dialogue, decision panel, debrief, menus |
| Bridge | One `EventBus` (named events in one constants file) + shared Zustand stores; Phaser touches stores through small helper functions |
| Backend | Existing Express API stays the only judge of scores and progress; Firebase Auth + Firestore; FastAPI AI service internal only |
| Assets | Free CC0 low-poly packs, one consistent style (Kenney City Kit Commercial/Suburban, Kenney Furniture Kit, Kenney or Quaternius rigged characters). Compressed with gltf-transform (Draco/meshopt, KTX2/WebP). Credits in `docs/ASSETS.md`. |
| Desktop controls | Third-person; WASD + mouse with pointer lock; Shift run; Space jump; E interact; P phone; Esc pause |
| Mobile controls | Virtual joystick bottom-left, camera drag on right half, context action button, phone button |
| Mobile app | Expo app keeps native account screens and runs the same web game in `react-native-webview`, Firebase ID token handed over by `postMessage` (never in the URL), low-quality preset |

### Performance budget

| Target | Budget |
|---|---|
| Desktop (integrated GPU) | 60 fps |
| Mid-range Android phone (WebView, landscape) | 30 fps |
| Draw calls on screen | < 150 |
| Triangles on screen | < 300k |
| Techniques | instanced repeated props, interiors loaded on entry, NPCs culled when far, shadows only on high quality |

Quality presets (low / medium / high) choose shadows, pixel ratio, draw
distance, NPC count and texture size; picked from device capability and
overridable in settings.

## 3. World

Locations in unlock order. Each replaces an existing mission or is new.

| # | Location | Replaces | Interior scene | Key props for scenarios |
|---|---|---|---|---|
| 1 | Home | tutorial mission | `HomeScene` | laptop, Wi-Fi router, phone |
| 2 | The Street + cafe | new | `CityScene` itself | USB stick, parking meter, cafe terrace, ATM, NPCs |
| 3 | Mail Centre | phishing mission | `MailCentreScene` | mail terminals |
| 4 | SecureBank | banking mission | `BankScene` | counter, teller, upgrades shop, bank PCs |
| 5 | Nexus Corp office | corporate mission | `OfficeScene` | SOC desks, wall screens, secure door, office PC |
| 6 | City Hospital | healthcare mission | `HospitalScene` | records desk, ward screens, infusion pumps |
| 7 | Power Plant | new industrial / ICS module | `PowerPlantScene` | gate badge reader, control room HMI screens, plant hall turbines, pipes, field gauges |

Home and Street unlock first. Mail Centre unlocks when both are complete; each
later location unlocks after the previous one; the final event unlocks after
scenario 27. Locked doors show a lock sign and message.

## 4. HUD meters and economy

| Meter | Lowered by | Effect |
|---|---|---|
| Security Health | successful attacks | at 0 the player replays the location's last scenario |
| Bank Balance (Rs) | scams that steal money | currency for upgrades |
| Privacy | data leaks | low privacy can trigger later identity-theft attacks |

**Upgrades shop** (SecureBank counter, bought with Bank Balance on the server):

| Upgrade | Example effect |
|---|---|
| Password manager | weak-password and reuse attacks less likely / less damaging |
| VPN | evil-twin Wi-Fi breach damage reduced |
| Hardware security key | MFA fatigue becomes harmless |
| Antivirus | malicious attachment / USB damage reduced |

Each upgrade changes specific scenarios, and the debrief explains why.

## 5. In-game phone

Apps: **Messages**, **Calls**, **Authenticator**, **Map**, **Cyber Buddy** (AI
chatbot). Many attacks arrive through the phone (SMS, calls, push requests,
voice notes). Opening the phone releases pointer lock and freezes player input.
Notification badge on new events. Phase 4 adds Wi-Fi network list (settings).

## 6. Core loop

```
explore → enter location → everyday task → attack triggers
  → spot warning signs (Cyber Sense HUD hint) → defend
  → blocked (XP, 1–3 stars)  |  breach (meters drop)
  → debrief card (lesson, red flags, real-life action, AI tip)
  → back to street (next attack or unlock)
```

Target visit length: 3–7 minutes per location visit.

## 7. Defence types

| Code | Type | UI |
|---|---|---|
| D | Decision | React `DecisionPanel`: options, one or more correct |
| T | Talk | React `DialogueOverlay`: branching tree, typewriter text, speaker portrait, 2–4 choices, optional timer |
| I | 3D investigation | Phaser `InvestigationMode`: camera eases to object, hotspots glow, player flags evidence and confirms |
| M | Mini-game | `MiniGameLauncher` pauses the 3D scene and launches a Phaser 2D scene by id; result returns via EventBus |

## 8. Scenarios (28)

Minimum viable set = first 2 per location.

| # | Location | Attack | Defence | Correct behaviour |
|---|---|---|---|---|
| 1 | Home | Default router password; neighbour's device on Wi-Fi | M Router Setup | change admin password, WPA2/3, remove unknown device |
| 2 | Home | Parcel smishing SMS | D | inspect link, report, delete |
| 3 | Home | Fake software update pop-up on laptop | D | close it, update from system settings |
| 4 | Home | Weak passwords creating bank and mail accounts | M Password Forge | strong unique passphrases (sets `weakPassword` flag if failed) |
| 5 | Street | USB stick "Salaries 2026" on pavement | D | hand it in, never plug it in |
| 6 | Street | QR sticker over parking meter's real code | I | spot sticker, check URL |
| 7 | Street | Cafe Wi-Fi "Cafe_Guest" vs "Cafe_Guest_FREE" (evil twin) | D | confirm with staff, VPN or mobile data |
| 8 | Street | ATM skimmer + shoulder surfer | I | inspect card slot and keypad overlay, cover PIN |
| 9 | Street | Vishing "bank fraud team" asks for OTP | T | refuse, hang up, call official number |
| 10 | Mail Centre | Phishing inbox on terminal | M Red-Flag Hunt | click every warning sign, timed |
| 11 | Mail Centre | "Invoice.pdf.exe" from known supplier | D → M Ransomware Recovery if opened | don't open; if opened: disconnect, find infected machine, restore right backup |
| 12 | Mail Centre | Voice-clone voice note from "family member" asking for money | T | ask shared secret, call back |
| 13 | SecureBank | Fake banking portal, look-alike domain | D | check domain and certificate |
| 14 | SecureBank | MFA fatigue push bombing on Authenticator | D | deny all, change password, report (more likely if `weakPassword`) |
| 15 | SecureBank | "New staff" teller asks for full card details | T | refuse, ask branch manager |
| 16 | SecureBank | Landlord's "new bank account" email (BEC) | D | verify on known number |
| 17 | Nexus Corp | SIEM alert triage | M Log Detective | flag malicious log lines |
| 18 | Nexus Corp | Brute force in progress | M Packet Firewall | allow/block packets by shown rules |
| 19 | Nexus Corp | Delivery person tailgating secure door | T | ask for badge, call reception |
| 20 | Nexus Corp | Deepfake CEO video call, urgent wire transfer | T | verify through second channel |
| 21 | City Hospital | Colleague asks to look up celebrity patient | D | refuse, log the request |
| 22 | City Hospital | Ransomware outbreak, ward screens lock | M Network Isolator | cut links before infection reaches critical nodes |
| 23 | City Hospital | Infusion pumps on old firmware | M Patch Rush | match each flaw to its fix |
| 24 | City Hospital | "IT support" asks nurse to read out password | T | refuse, report |
| 25 | Power Plant | Spear phish to plant engineer | M Red-Flag Hunt (hard) | role-tailored red flags |
| 26 | Power Plant | IT → OT pivot | M Segment the Plant | firewalls + DMZ between IT and OT |
| 27 | Power Plant | Tampered controller logic: HMI normal, sensors drift | I | compare HMI with field gauges, trip to safe mode |
| 28 | Power Plant | Final coordinated city attack | all types | handle sub-attacks in priority order under one timer |

Power Plant content stays generic and non-operational: generic "turbine" and
"cooling pump" readings, no real PLC models, protocol details or plant names.

### Mini-games (Phaser 2D scenes)

| Mini-game | Scenarios | Feel |
|---|---|---|
| RouterSetupGame | 1 | configuration checklist puzzle |
| PasswordForgeGame | 4 | live crack-time estimate (zxcvbn or documented estimate); typed password never stored or sent |
| RedFlagHuntGame | 10, 25 | click every warning sign in an email/web page, timed |
| RansomwareRecoveryGame | 11 | 3-step sequence under a timer |
| LogDetectiveGame | 17 | reading and spotting |
| PacketFirewallGame | 18 | fast arcade reflexes |
| NetworkIsolatorGame | 22 | strategy puzzle |
| PatchRushGame | 23 | drag-and-drop matching |
| SegmentThePlantGame | 26 | place firewalls/DMZ; attacker path animates |

Each: 60–120 s, 3 difficulty levels, clear win/lose, keyboard + mouse + touch,
first-time how-to card, a result summary (`gameId, score, durationMs, events`)
the server validates. Pure rules/scoring logic lives in plain JS modules with
tests.

## 9. Systems

| System | Behaviour |
|---|---|
| Attack Director (server) | never repeats the previous scenario; prefers unplayed; then weights toward attack types with the player's lowest success rate; only serves scenarios unlocked for the location; picks a stored variant (content file or approved AI pool) |
| Consequences | meters change on breach/block and carry across locations; cross-scenario flags (`weakPassword`, `leakedEmail`, …) set by the server and read by the Director |
| Stars and streaks | 1–3 stars from accuracy and time, computed and saved by the server |
| Cyber Sense | HUD pulse while an attack is active; off on hard difficulty / New Game+ |
| Pacing | 3–7 minute visits |
| Collectibles | tip cards |
| Upgrades | see §4 |
| New Game+ | replay locations at hard difficulty with Cyber Sense off |

### Scenario data (server/content/scenarios/<location>.js)

`id, location, attackType, defenceType, difficulty, story, staging` (world
objects / phone events that trigger it), `variants` (≥ 3: names, senders,
domains, amounts), correct outcome(s), consequence values for success and
failure, `debrief` (lesson, 2–4 red flags, real-life action). Zod schemas per
defence type in `scenarioSchema.js`.

### World state (users/{uid}.worldState, server-written only)

`unlockedLocations, meters, upgrades, flags, stars`, plus the Director's
history (`completed, played, typeStats, lastScenarioId, lastVariant, replay`),
open encounter ids per location and `xp`. Encounters are in `encounters/{id}`
(no client access).

### Endpoints (Phase 3+)

Phase 3 change: encounters got their own `/api/encounters` routes instead of
reusing the legacy mission `/api/attempts` ones (different collection, a
begin step that starts the server clock, multi-step Talk). Authoring guide:
`docs/SCENARIO_AUTHORING.md`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/world/state` | unlocked locations, meters, upgrades, flags, stars, XP, per-location progress |
| POST | `/api/director/next` `{location}` | the location's open encounter, or a new one (staging only, no answers) |
| POST | `/api/encounters/:id/begin` | starts the server clock; defence payload without answers |
| POST | `/api/encounters/:id/respond` | D `{optionIds}`, T `{nodeId, choiceId}` (one step), I `{flagged, decisionId}` |
| POST | `/api/encounters/:id/minigame` | `{gameId, score, durationMs, events}`; rejects impossible values |
| POST | `/api/admin/scenarios/generate` | AI variant drafts → `scenarioPool` (Phase 8) |
| GET/PATCH/POST | `/api/admin/scenarios/pool[/:id[/approve\|/reject]]` | review pool, audit-logged (Phase 8) |
| POST | `/api/chat` | Cyber Buddy (exists; extended Phase 8) |

## 10. AI

- Scenario **variants are generated ahead of time**: Groq free tier by default
  through an OpenAI-compatible client (OpenAI optional; `AI_PROVIDER=groq|openai|none`),
  validated with Pydantic, safety-checked (no operational instructions, real
  brands or real people), reviewed and approved by an admin, stored in
  Firestore `scenarioPool` with provider, model, prompt version, timestamp.
- **No AI call during an attack.** Live AI only for Cyber Buddy and debrief
  tips, with caching, per-user rate limits and fixed-tip fallbacks. Cyber Buddy
  never receives the correct answer while an attempt is open.
- 429 handling: retry with backoff, per-minute limiter, fallbacks.

## 11. Phases

| Phase | Deliverable | Sprint note |
|---|---|---|
| 0 | CLAUDE.md, GAME_PLAN.md, AUDIT.md, branch `feature/cybercity` | — |
| 1 | Phaser + Enable3D in React; BootScene, CityScene blockout; player controller + camera; stores; `/play`; quality presets; Vitest | sprint-3 |
| 2 | CC0 city and 7 interiors; rigged player; NPCs; interaction system; HUD, phone, pause menu; perf profiling | sprint-4 |
| 3 | Scenario schemas, Attack Director, world state, endpoints; ScenarioRunner, 4 defence UIs, consequences, Cyber Sense, debrief, stars; authoring guide | sprint-5 |
| 4 | Home + Street (1–9), Router Setup, Password Forge, intro + tutorial; retire tutorial mission | sprint-6 |
| 5 | Mail Centre + SecureBank (10–16), Red-Flag Hunt, Ransomware Recovery, Authenticator, upgrades shop, flags; retire phishing/banking | sprint-7 |
| 6 | Nexus Corp + Hospital (17–24), 4 mini-games; retire corporate/healthcare, MissionRunner and R3F | sprint-8 |
| 7 | Power Plant (25–28), Segment the Plant, final event, ending, results, credits, New Game+ | sprint-9 |
| 8 | Groq provider, variants pipeline, admin review, Director uses pool, Cyber Buddy, debrief tips; docs/AI.md | sprint-10 |
| 9 | Expo WebView GameScreen + token bridge; touch controls + phone preset; delete old mobile missions; admin analytics | sprint-11 |
| 10 | Audio, accessibility, Playwright E2E, perf pass, bug bash, pre/post study, deploy v1.0.0, docs/phase2/ drafts, demo script | sprint-12 |
