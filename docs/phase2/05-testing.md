# Chapter 6 (draft): Testing

## 6.1 Strategy

Game rules live in plain modules outside Phaser scenes so they can be unit
tested (CLAUDE.md rule 8). The API is tested with an in-memory Firestore fake;
the whole system is tested end-to-end against the Firebase emulators. Every
push and pull request runs all suites in GitHub Actions; a phase is done only
when lint, build and tests pass.

## 6.2 Unit and integration tests (v1.0.0)

| Suite | Tool | Files | Tests | What it covers |
|---|---|---|---|---|
| Web client | Vitest | 13 | 231 | movement and camera maths, touch stick, stores, mini-game rules (all 9), tutorial, world/transition logic, scenario runner, native bridge protocol, audio rules and music generation, key remapping, settings sanitising and sync, captions, reduced-motion helpers |
| API | node:test | 18 | 172 | scoring, stars and XP, Director weighting, encounter rules per defence type, final event, world service transactions, shop, leaderboard, analytics aggregation, variant pool, Cyber Buddy, study flow and statistics, settings, demo world |
| AI service | pytest | — | 46 | provider retries and back-off, variant validation and retry, safety filter, Buddy and tip fallbacks |
| Mobile | node:test | 1 | 8 | WebView bridge message validation, origin check, fps summary |
| **Total** | | | **457** | |

Statistical code is checked against published t-table values (p = 0.05 at
t = 2.228, df = 10; p = 0.01 at t = 3.169, df = 10) and a worked example.

## 6.3 End-to-end tests

Playwright drives a real Chromium against the Vite dev server and the API, both
connected to the Firebase Auth and Firestore emulators (so the Firestore rules
are exercised too). WebGL runs in software (SwiftShader).

| # | Test | Result |
|---|---|---|
| E1 | Register through the form, sign out, sign in | Pass |
| E2 | A new player is sent to the study consent before the city, declines, reaches `/play` | Pass |
| E3 | Home, attack #2 (courier SMS): open it on the phone, choose only safe actions → "Attack blocked"; Firestore shows the encounter blocked, the scenario completed and XP awarded | Pass |
| E4 | Same attack, pay the fee → "Breach"; Bank Balance lowered and the `leaked-card` flag set | Pass |
| E5 | Admin approves a seeded AI draft variant; the pool entry becomes approved and the audit log records it | Pass |

The first E3/E4 run found a real defect: on touch screens the camera look-drag
layer covered the HUD phone button, so phone players could not open the phone
while walking. Fixed in `a03fc65`.

## 6.4 Device testing — TODO (fill in on the devices)

| Device | OS / browser | Resolution | Checks | Result |
|---|---|---|---|---|
| Desktop **TODO** | Windows / Chrome | 1920×1080 | full playthrough, keyboard-only menus | |
| Laptop **TODO** | macOS / Safari or Chrome | | | |
| Phone **TODO** (mid-range Android) | Expo app | 360×780 landscape | sign-in handoff, touch controls, all mini-games, pause on background | |
| Phone 2 **TODO** | Chrome | 412×915 landscape | HUD, phone, dialogue, debrief layout | |

## 6.5 Performance — TODO (measure with `?fps=1`)

Budget: 60 fps desktop, 30 fps phones, < 150 draw calls and < 300k triangles on
screen.

| Scene | Desktop fps | Draw calls | Triangles | Phone fps | Notes |
|---|---|---|---|---|---|
| City street | | | | | |
| Home | | | | | |
| Mail Centre | | | | | |
| SecureBank | | | | | |
| Nexus Corp | | | | | |
| City Hospital | | | | | |
| Power Plant | | | | | |
| Mini-game (Packet Firewall) | | | | | |

Earlier measurements are in `docs/sprint-4.md` to `docs/sprint-9.md`.

## 6.6 Accessibility checks

| Check | How | Result |
|---|---|---|
| Keyboard-only: pause menu, settings tabs, decision panel, debrief, phone, study quiz | Tab / Shift+Tab / Enter / arrows | **TODO** |
| Visible focus on every control | `:focus-visible` outline | **TODO** |
| Status never by colour alone | meters: icon + number + "Low"; outcomes: icon + word | Implemented |
| Flashing ≤ 3 Hz | unit test on the blink helper; alarm reduced from ~4.8 Hz | Pass |
| Captions for voice and sound cues | play #12 voice note with Subtitles on | **TODO** |
