# Known issues — CyberCity v1.0.0

Open issues at release, gathered from the sprint notes (sprint-3 to sprint-12)
and checked against the code. Severity: **High** affects play or data,
**Medium** is noticeable, **Low** is cosmetic. Nothing here blocks a full
playthrough.

## Still to verify on real hardware

These are not known bugs. They are checks that have not been made yet.

| Item | Status |
|---|---|
| fps per scene on a mid-range Android phone (target 30) and a desktop (target 60) | Desktop street measured on an Intel UHD 630 (see V9); phone still TODO, see `docs/phase2/05-testing.md` §6.5 |
| Device checklist in the Expo app (sign-in handoff, pause on background, all mini-games) | Bridge checked with a simulated WebView (sprint-13 follow-up); on a real device still TODO, see sprint-11 |
| Bug bash on the deployed build (Firebase Hosting + Render) | TODO |
| Keyboard-only pass over every overlay with a screen reader spot check | TODO |

## Gameplay

| # | Issue | Severity | Notes / workaround |
|---|---|---|---|
| G1 | Network Isolator spreads while a new player is still reading the map; first-time players often lose the first try | Medium | Easy level is gentler; consider pausing spread until the first click |
| G2 | The par-time star counts from `begin`, so leaving an encounter open (reload, "Not now") costs the speed star | Low | by design, server time is the only trusted clock |
| G3 | Router Setup shows green/amber as soon as a row changes, so a player can click through | Low | Hard adds a decoy and a mistake penalty |
| G4 | Home's laptop hosts #3 and #4; the player cannot tell which is armed until it appears | Low | |
| G5 | Results show time inside attacks only, not time walking the city | Low | |
| G6 | After New Game+ the player stays where they were (e.g. inside the plant) | Low | a toast says to head Home |
| G7 | How-to cards are remembered per device (`cybercity-howto-seen`), so a new account on a used browser skips them | Low | the intro is per account |
| G8 | Legacy missions can still be started directly through `POST /api/attempts`; the client no longer links to them | Low | kept for the history test |
| G9 | "Missions completed" on the dashboard and profile counts only legacy missions; the leaderboard counts both as "attacks stopped" | Low | |

## World and visuals

| # | Issue | Severity | Notes |
|---|---|---|---|
| V1 | Buildings, ATM, counters, server racks and similar are procedural code geometry (detailed since sprint-13); HMI consoles and turbines are still simple prefabs | Low | candidate CC0 packs listed in `docs/ASSETS.md` |
| V2 | Parasols and NPCs have no camera collider; the camera can sit inside a parasol at the café | Low | street-tree canopies between the camera and the player are now hidden (`player/occlusion.js`) |
| V3 | NPCs and the hospital tailgater have no physics and can walk through props | Low | |
| V4 | The ending camera orbit can clip into nearby walls (behind the dimmed results card) | Low | |
| V5 | The staging label over the bank PC is large while the camera frames the screen | Low | |
| V6 | Talk overlays show a phone icon also for a person standing in front of you (#15) | Low | |
| V7 | The repeater's "3,000 rpm" row sits close to its "✓ OK" tag at small sizes | Low | |
| V8 | Graphics-quality changes swap materials (PBR / Lambert) on the next scene load, not instantly | Low | walk through a door, or reload |
| V9 | PBR (medium/high) is too slow on integrated GPUs: street on an Intel UHD 630 (Chrome, 1779×857, DPR 2) runs medium ≈ 24 fps, low ≈ 48 fps | Medium | `auto` now picks low on integrated GPUs; phones not yet measured |
| V10 | When the follow camera rises above a ceiling, the room is seen without it (ceilings face down only) | Low | intended: keeps the player visible |
| V11 | Street triangles are about 195k on phone (no shadows) and 215k on high including the shadow pass; within the 300k budget but the largest share is façade detail | Low | drop balconies/ACs beyond 60 m if phones struggle |

## Accessibility and audio

| # | Issue | Severity | Notes |
|---|---|---|---|
| A1 | The colour-safe palette remaps the React UI (HUD, overlays, menus, admin); the Phaser mini-game canvases keep their own colours | Medium | every mini-game state also has a shape, icon or label, so colour is never the only cue |
| A2 | Key remapping covers walking, running, jump, interact and phone; mini-games use their own fixed keys (shown on each how-to card) | Low | |
| A3 | Voice notes use the browser's `speechSynthesis`; voices differ per browser, and with none, Play is disabled | Low | the transcript and captions always work |
| A4 | Music is a simple procedural loop per location; it repeats every 4 bars | Low | volume or mute per bus in Settings |

## AI

| # | Issue | Severity | Notes |
|---|---|---|---|
| I1 | Cyber Buddy rate limits and its answer cache are in memory per API process | Medium with several instances | move to Firestore or Redis before scaling out; one Render instance is fine |
| I2 | The fallback tip is chosen by the nearby attack type, not the question | Low | only when no AI key is set or the provider is down |
| I3 | Approved pool variants are cached for 60 s per instance; a rejection can take up to a minute to stop new encounters | Low | encounters already armed keep their text by design |
| I4 | The admin variant preview shows the defence text, not the 3D staging | Low | |

## Admin, analytics and study

| # | Issue | Severity | Notes |
|---|---|---|---|
| S1 | Analytics reads up to 5,000 encounters per request (the page warns when truncated) | Medium at scale | narrow the dates, or add daily counters |
| S2 | Analytics groups (`admins`, `players`, `ngplus`) and the funnel use the player's current state, not the state at play time | Low | |
| S3 | The study post-test reuses the pre-test questions (shuffled); there is a practice effect and no control group | Medium (validity) | discussed in Evaluation 7.2 |
| S4 | Study summary and CSV read every `studyResults` document; fine for hundreds of participants | Low | |

## Deployment and platform

| # | Issue | Severity | Notes |
|---|---|---|---|
| D1 | Render free services sleep after ~15 min; the first request takes up to a minute | Medium for demos | the game shows "server unreachable" with Retry; open `/api/health` before a demo |
| D2 | A release APK needs the hosted `https` URLs; the dev setup's `http` only works in Expo Go | Medium | see SETUP_GUIDE §6.3 |
| D3 | The game needs WebGL 2 and WebAssembly; very old phones and some in-app browsers fail | Low | a clear message is shown |
| D4 | Enable3D 0.26.1 quirks are worked around in our code (renderer disposal, style tags, probe context) and must be re-checked on any engine change | Low | engine versions are pinned |
| D5 | e2e tests pin firebase-tools 15.x because 16 needs Java 25 | Low | |
| D6 | One 1×1 WebGL context from a library probe stays live per page load | Low | does not grow with remounts |
