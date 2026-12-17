# Sprint 9 — Power Plant and the finale (Phase 7)

The Power Plant is playable with scenarios #25–#27, and #28 (the final
coordinated attack) ends the story. After it come an ending cutscene, a
results screen, credits and New Game+.

## What changed

### Content (`server/content/scenarios/plant.js`)

| # | Id | Where | Defence | Variants |
|---|---|---|---|---|
| 25 | `plant-spear-phish` | engineer's desk (`plant:eng-desk`) | M Red-Flag Hunt, always Hard (`params.level: 3`), pass 700 | vendor update, conference, safety audit |
| 26 | `plant-it-ot-pivot` | network cabinet (`plant:network-cabinet`) | M Segment the Plant, pass 600 | attacker on office PC, file server, mail server |
| 27 | `plant-hmi-tamper` | gauge board (`plant:gauge-board`) | I: 8 hotspots (HMI vs field gauge for 4 sensors), 3 evidence needed, safety trip | unit 1, unit 2, night shift |
| 28 | `plant-final-event` | whole plant, 3 s after entering | F: order 3 alerts, then handle each; 300 s clock | storm, blackout, payday |

- #28's alerts are existing scenarios replayed as steps:
  - hospital ransomware outbreak (priority 1);
  - a bank attack (MFA fatigue or a landlord payment-change email, priority 2);
  - a phone scam (bank vishing, a cloned voice or a parcel smish, priority 3).
- `after` makes the Director hold #28 until #25–#27 are complete.
- Plant content is generic and non-operational: "turbine", "cooling pump" and a fictional plant only.

### Server

- New defence type **F** (`finalDefence` in `scenarioSchema.js`):
  - The loader checks every step's scenario, variant and type, and that priorities run 1..n.
  - `services/finalEvent.js` (pure) handles the order, each step, pairwise priority scoring, the clock and the final verdict.
  - `worldService` stores the final's progress on the encounter, so a reload resumes the alert in progress.
  - A `{ timeout: true }` answer is accepted only within 3 s of the server's own clock.
- `services/gameEnd.js`:
  - `gameResults` returns stars per location, meters, attacks blocked and faced, the weakest attack type and time spent in attacks.
  - `newGamePlus` locks every location again and keeps upgrades, XP and stars.
- Blocking #28 sets `gameComplete`, `finishedAt` and adds to `playMs`.
- New Game+ sets `hard: true`. Begin then sends `cyberSense: false`, and every mini-game and recovery stage gets `params.level = 3`.
- `segment-the-plant` limits in `content/minigames.js`.

### Client

- **Segment the Plant** (`minigames/segmentPlant.js` rules, `SegmentThePlantGame.js` scene):
  - The map has office (IT), DMZ and control systems (OT) columns.
  - Tap a link to firewall it. Tap the historian or vendor access to slide it into the DMZ. Run attack animates the attacker hop by hop.
  - To win, the attacker must not reach OT and every business flow must keep working.
  - Levels:

    | Level | Firewalls | DMZ | Time | Extras |
    |---|---|---|---|---|
    | 1 | 2 | 1 | 150 s | — |
    | 2 | 3 | 2 | 120 s | vendor access, dual-connected laptop |
    | 3 | 3 | 2 | 90 s | old test cable; flows are only checked when you run |

  - Keyboard: ← → to choose, Enter to toggle, Space to run.
- **Forced levels**: `params.level` makes the picker offer one level (`levelPolicy.js`).
- **Power Plant interior** (`interiors/layouts.js`, `kit/hmi.js`):
  - Gate with barrier and badge reader.
  - Control room with consoles facing two canvas-texture wall screens (unit overview, alarms) and HMI repeaters on the consoles.
  - Plant hall with turbines, pipes, safety rail and field gauges.
  - The #27 gauge board: HMI repeater plus four analogue dials with needle meshes. When #27 is investigated, both sides show that variant's readings (parsed from the hotspot labels) and the needles drift.
  - Slow amber beacons; red flashing beacons and a "CITY-WIDE ALERT" banner for #28.
  - A synthesised machine hum (`systems/ambience.js`) that follows the volume setting and stops when you leave.
  - `api.custom()` and `api.on()` were added to `InteriorScene` for this.
- **Final event**:
  - `ScenarioRunner` handles F. The `FinalAlertPanel` puts alerts in order. A countdown banner (`FinalTimer`) sits in the left column and stays visible over mini-games.
  - Every alert lands on the phone as an emergency message and is marked handled as it is dealt with.
  - Each alert reuses the normal Decision, Talk and mini-game panels. Each answer carries its `stepId`.
  - When the time runs out, any open mini-game closes (`MINIGAME_ABORT`) and the timeout is reported.
  - "Not now" is hidden.
  - The debrief shows each alert's outcome, your order against the best order, and why.
- **Ending** (`ui/ending/`):
  - Five captions over a slowly circling camera (skippable).
  - Results: stars per location, attacks blocked, meters, "Practise next" (weakest type), time facing attacks.
  - Credits, including the CC0 Kenney packs from `docs/ASSETS.md`.
  - A New Game+ button. The HUD and phone hide during the ending.
- **Missions page**: the plant blurb is updated. A "Story complete" banner has a New Game+ button; the New Game+ banner shows the run number.

### Bundle size (`vite build`, `dist/assets/*.js`, gzip per file)

| | Phase 6 | Phase 7 | Change |
|---|---|---|---|
| Total JS, raw | 3,682,621 B | 3,724,023 B | +41,402 B (+1.1%) |
| Total JS, gzip | 1,020,270 B | 1,032,730 B | +12,460 B (+1.2%) |

## Tests

- **Server: 122 tests.**
  - `finalEvent.test.js`: order, steps, priority score, the clock, late answers.
  - `gameEnd.test.js`: results, New Game+, Director `after`.
  - `worldService.test.js`:
    - plant `after` order;
    - a start-to-finish run of all 28 scenarios → results → New Game+ (Cyber Sense off, level 3);
    - New Game+ refused before the end;
    - late final answers.
  - Plant content and final-event reference errors in `cityScenarios.test.js`.
- **Client: 178 tests.**
  - `segmentPlant.test.js`: rules, scoring, solutions, and a brute-force check that every Easy/Normal win uses the DMZ.
  - `plant.test.js`:
    - needle angles, hum loudness, gauge-board readings;
    - ending content: every server attack type has a readable name, credits name the packs, captions are short enough to read.
  - Final-event runner tests in `scenarios.test.js`:
    - order, then steps with `stepId`, then verdict, then ending;
    - timeout aborts the mini-game;
    - can't defer;
    - reload resumes.
  - Forced-level policy.
  - `tutorial.test.js`: the intro is remembered per account, not per device.
  - `minigames.test.js`: the reported duration always covers the last event.
- Lint clean. Build passes. CI already runs both suites (new files are picked up automatically).

## How to run

```bash
cd server && npm run dev                                   # http://localhost:5001
cd client/fyp-f25-cybersecurity-game && npm run dev        # http://localhost:5173/play
```

## Playthrough checklist

Desktop Chrome, against the real API and Firestore. The checks marked ✔ were done on the existing test account, which had every location through City Hospital secured.

Power Plant, in `/play`, through the real panels:
- [x] Interior:
  - The gate, the control room screens (readable), consoles facing the screens, the gauge board and the beacons render.
  - No console errors. 48 fps, about 50 draw calls, about 2.5k triangles.
- [x] #26 Segment the Plant, Normal, attacker on the mail server:
  - The DMZ slide and firewalls work by mouse.
  - The attack animation stops at the DMZ.
  - Result: "The plant is segmented", 800/1000. Debrief: blocked, 2★.
- [x] #25 Red-Flag Hunt:
  - The picker offers **only Hard** ("This attack is played at this level").
  - 4 signs marked → blocked, 3★.
- [x] #27 Investigation:
  - The camera frames the board. The repeater shows the variant's HMI values (58 bar, 455 m³/h). The dials show the field values (about 3,360 rpm, about 290 m³/h).
  - The markers sit beside the readings.
  - 4 flags + safety trip → blocked, 2★.
  - The board returns to normal afterwards.
- [x] #28 Final event:
  - It starts by itself about 3 s after #27's debrief.
  - The order panel, the countdown and 3 phone notifications appear.
  - Order hospital → bank → phone.
  - Network Isolator (Normal), contained 782 → the BEC decision opens next ("1 of 3") → the cloned-voice Talk → blocked.
  - Debrief: all 3 blocked, your order = best order, priority 100%. Button: "See the ending".
- [x] Ending:
  - Captions with the orbiting camera; Skip works.
  - Results: 77/84★, 28 of 38 attacks blocked (74%), meters, "Practise next: Ransomware 3 of 6".
  - Credits list the asset packs.
  - "Back to the city" returns control. Nothing is armed in the plant afterwards.
- [x] Missions page: all seven locations Secured, the "Story complete" banner and the New Game+ button.
- [x] New Game+ (server tests): locations re-lock, `cyberSense: false`, mini-games forced to level 3, upgrades, XP and stars kept, refused before the story ends. It was not pressed on the shared test account because it resets that account's progress.
- [ ] Clock running out in the browser (5 minutes idle). Covered by runner and server tests only.
- [x] **Full game start to finish on a fresh account** (`abc`, created by the team on 17 Dec 2026; agent-driven run, see "Total play time"):
  - Intro and the 5-step tutorial played (they were skipped before the per-account fix, `67e4828`).
  - Home → Street → Mail Centre → SecureBank → Nexus Corp → City Hospital → Power Plant, each unlocking the next; then the finale and the ending.
  - Every attack arrived through its real trigger: walking to the object and pressing E, phone messages / calls / mail / authenticator, and the finale on entering the plant.
  - 28 of 29 attempts blocked. #22 Network Isolator was lost once (breach, Security −25, Privacy −15) and blocked on the replay the Director offered (2★).
  - Finale: order hospital → bank → phone = best order, priority 100%, all three blocked, 2★.
  - Results: **80/84★**, 28 of 29 blocked (97%), **14 min facing attacks**, meters 75 / Rs 50,000 / 85, "Practise next: Ransomware 3 of 4". Credits and "Back to the city" work.
  - Missions page: seven Secured, "Story complete" banner. **New Game+ pressed on this account**: locations re-lock to Home + Street, banner "New Game+ 1: every attack on Hard, Cyber Sense off".
  - Bug found and fixed on the way (`1515008`): about every other mini-game result was refused ("Events are out of order", the final event was logged 1 ms after the duration) and the panel stayed hidden, leaving the player stuck. The duration now covers the last event, and a refused result brings the panel back with "Play again".
- [x] Walking and pressing E in the 3D world: the player was walked with real WASD key events and every staged object was used with E. The automated browser can't hold pointer lock, so after each debrief the pause was cleared through the session store instead of a click.

### Total play time

**Measured on the fresh-account run: about 38 minutes wall clock** (17 Dec 2026, 20:29:36 → 21:07:55 UTC, from "Start playing" after the intro to the results screen). The results screen reports **14 min facing attacks**.

The run was driven by an agent through the browser, so it is not a human time:
- reading is near-instant, but every click waits for a tool round trip (about 2-5 s each), and walking used the same speed as a player;
- two real-time games (Packet Firewall, Network Isolator) were played by a script tapping through the scene's own Block/Allow and cut actions, because click latency is longer than a turn;
- one mini-game was repeated after the bug above and one scenario (#22) was replayed.

A first-time human playthrough should take longer: expect **45-60 minutes**. For scale:
- The par times of the 28 required scenarios add up to 2,175 s (**36 min**) of time inside attacks: Home 5.5, Street 5.1, Mail 3.5, Bank 3.5, Office 4.9, Hospital 4.8, Plant 9 min.
- Walking between locations, the intro, how-to cards and debriefs come on top, so a first playthrough will be longer than that.
- The results screen reports only time inside attacks (`playMs`, begin → verdict), labelled "facing attacks".

## API changes

- `POST /api/encounters/:id/begin` for an F defence returns:
  - `defence { type: "F", prompt, alert, timerSec, secondsLeft, steps: [{ id, location, label }] }`, sorted by id, with no priorities or reasons;
  - `current` (the step in progress) after a reload;
  - `cyberSense` is `false` on New Game+.
- `POST /api/encounters/:id/respond`:
  - `{ order: [...] }` first;
  - then the step's normal body plus `stepId`;
  - or `{ timeout: true }`.
  - Replies: `{ done: false, step }` (the next alert), `{ done: false, node }` (a Talk step continues), or `{ done: true, result }`.
- `POST /api/encounters/:id/minigame` accepts `stepId` for a mini-game alert.
- Results:
  - `debrief.reveal.final { late, priorityScore, yourOrder, bestOrder, steps[{ id, label, location, priority, why, outcome, reveal }] }`;
  - `result.gameComplete`.
- New: `GET /api/world/results` and `POST /api/world/new-game-plus` (an error before the story is finished).
- `GET /api/world/state` adds `gameComplete`, `ngPlus`, `hard`.
- Scenario schema: `after`, defence type `F`, attack type `coordinated`.

## Known issues

- The total play time was measured on an agent-driven run (about 38 min); a timed run by a first-time human player is still worth doing for the study in Phase 10.
- How-to cards are remembered per device (`cybercity-howto-seen`), so a new account on a used browser skips them (the intro is per account since `67e4828`).
- Network Isolator turns keep spreading while the player studies the map; new players can lose it on the first try (it happened on the fresh-account run).
- Results show time inside attacks only; time walking the city is not tracked.
- After New Game+ the player stays wherever they were (for example inside the now-locked plant) and walks out normally. A toast says to head Home.
- The repeater's "3,000 rpm" row sits close to its "✓ OK" tag at small sizes.
- The ending camera orbit can clip into nearby walls (behind the dimmed results card).
- Carried over: the Firestore `users` list rule waits for mobile to move to the API (Phase 9); the tailgater has no collision.
