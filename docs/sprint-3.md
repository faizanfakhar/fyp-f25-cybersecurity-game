# Sprint 3 — CyberCity foundation (Phase 1)

Phaser 3 + Enable3D run inside the React app. A third-person player walks, runs, jumps and
collides on a blocked-out street at `/play`. The React ↔ Phaser bridge and Zustand stores that
every later phase uses are in place.

## What changed

- **Pinned engine.** `phaser@3.90.0`, `@enable3d/phaser-extension@0.26.1`, `three@0.171.0`
  (exact, no caret), `zustand@5.1.0`. three moved down from 0.187 to the version Enable3D
  needs; R3F/drei stay for the legacy mission stage until Phase 6.
- **Ammo.js** physics files are served from `public/lib/` and loaded with Enable3D's
  `PhysicsLoader` (`src/game/engine/ammo.js`).
- **Legacy stage moved.** The R3F backdrop is now `src/game/legacy-stage/`; `MissionRunner`
  imports from there and legacy missions still play. The 4 unused files in
  `src/game/scenes/` were deleted, along with client-side scoring.
- **Engine** (`src/game/engine/`):
  - `PhaserGame.jsx` mounts and destroys the game cleanly, survives StrictMode double mounts
    and route changes (checked: 5 round trips `/play` ⇄ `/dashboard`, no live contexts left).
  - `createGame.js` builds the game and tears down what neither library cleans up: three.js
    renderers (dispose + lose context), Enable3D's `<style>` tag, the custom Phaser context
    and Enable3D's WebGL2 probe context (see Known issues).
  - `EventBus.js` + `events.js` (every event name in one constants file), `config.js` (WebGL,
    transparent, `Scale.RESIZE`), `quality.js` (presets), `rendererRegistry.js`.
- **Scenes** (`src/game/scenes/`): `BootScene` loads ammo and reports progress; `CityScene`
  (Scene3D) builds ground, road, pavements, 7 placeholder buildings with door markers and
  name labels, lamps, lighting, sky colour and fog. Layout data is in `cityLayout.js`.
- **Player** (`src/game/player/`): capsule physics body with placeholder mesh; WASD relative
  to the camera, Shift runs, Space jumps when grounded; pointer-lock mouse look;
  `ThirdPersonCamera` follows smoothly and snaps in when a raycast hits a wall; Esc / losing
  pointer lock emits `PAUSE`. Movement maths is pure (`movement.js`).
- **Stores** (`src/game/store/`): `playerStore` (position, location, meter placeholders),
  `settingsStore` (quality, mouse sensitivity, invert Y, volume; persisted to localStorage),
  `sessionStore` (loading → ready → playing ⇄ paused, error). Phaser only touches them
  through `bridge.js`; position writes are throttled to 5 Hz.
- **`/play`** (protected, lazy-loaded): full-screen game + `GameOverlay` with click-to-play,
  controls help, pause panel (quality, sensitivity, invert Y) and, in dev builds, an
  FPS / draw-call / triangle counter.
- **Quality presets** low / medium / high (shadows, pixel ratio cap 1 / 1.5 / 2, draw
  distance 90 / 150 / 240 m). "Auto" picks from touch, memory and core count; phones get low.
- **Vitest** (`npm test`): stores, movement / look / camera maths, quality picker, city layout
  (34 tests). CI runs it.

### Fixes after browser testing

- **three.js canvas drawn at 2× and cropped on retina screens.** Enable3D copies the Phaser
  canvas's inline size onto the three.js canvas on every resize; under `Scale.RESIZE` that is
  empty, so with pixel ratio 2 the canvas took its backing-store size as its CSS size. Fixed
  with a CSS rule in `src/index.css` pinning both canvases to the container. FPS on the test
  Mac went from ~20–27 to ~49 (it was rendering 4× the pixels).
- **One WebGL context leaked per `/play` mount.** Enable3D's `Canvas()` opens a WebGL2 context
  on a throwaway canvas to test support and never releases it (Chrome allows ~16 live
  contexts). `createGame.js` now releases it.
- **Legacy mission threw `removeChild` on "Begin mission".** drei `<Html>`'s cleanup
  unmounts its inner React root synchronously during React 19's commit, which throws (with
  or without StrictMode). The legacy stage now uses `legacy-stage/StageHtml.jsx`, a small
  replacement that projects the label each frame and defers the unmount by one tick.
- **Real brands in legacy content** (PayPal, Google, GitHub, HBL, Meezan, UBL, MCB, Allied
  Bank, BankIslami, a team member's GitHub username) replaced with fictional names in
  `server/content/missions.js` and the mobile screens.
- **Bundle size.** `MissionRunner` (R3F) and the admin dashboard are lazy-loaded like `/play`:
  the entry chunk went from 2,168 kB to 853 kB. The Phaser chunk (1.5 MB, `/play` only) is
  engine-sized; the warning limit is set to 1,600 kB in `vite.config.js` with a comment.

## Measured (dev build, Chrome, MacBook, 1784×884 @ DPR 2, high preset)

| Scene | Draw calls | Triangles | FPS |
|---|---|---|---|
| CityScene blockout | 13 | 1.2k | ~49 (tab under automation; expect 60 in normal use) |

Walk 4.57 m/s (target 4.5), run 7.87 m/s (target 8), jump peak ≈ 1.5 m.

## How to run

```bash
cd client/fyp-f25-cybersecurity-game
npm install
npm run dev     # http://localhost:5173/play (sign in first)
npm run lint && npm run build && npm test
```

Start the API (`server/`, `npm run dev`) to play legacy missions.

## API changes

None.

## Known issues

- Enable3D 0.26.1 quirks worked around in our code rather than patched: it never disposes its
  renderer (we do it in `createGame.js`), appends a `<style>` tag per scene start (removed on
  teardown), leaks its WebGL2 probe (released), and overwrites the three.js canvas style on
  resize (CSS rule).
- One 1×1 WebGL context is created once per page load by a library probe and stays live; it
  does not grow with remounts.
- oxlint reports 3 `only-export-components` warnings in `legacy-stage/` (deleted in Phase 6).
- The SIEM mission log still names `winword.exe` (Microsoft Word) as a process; kept as a
  realistic process name rather than a brand in the story.
