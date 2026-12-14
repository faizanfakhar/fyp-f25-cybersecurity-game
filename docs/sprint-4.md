# Sprint 4 — City, interiors, HUD, phone (Phase 2)

The street is dressed with CC0 models, all six interiors are enterable through
door transitions, and the player, townspeople and staff are rigged characters.
The HUD, in-game phone, interaction prompt and toasts are in place.

## What changed

- **Interaction system** (`systems/interaction.js`, tested): the nearest object
  in front of the player shows "E Inspect laptop"; ties keep the current target
  so the prompt does not flicker. Interactable ids (`home:laptop`, `street:atm`,
  …) are what scenarios hook into from Phase 3.
- **Doors and interiors** (`systems/transitions.js`, `InteriorScene.js`,
  `interiors/layouts.js`): a door pad fades out, preloads the next scene's
  models and starts it; the exit pad returns the player outside the right
  building. Locked doors show a lock sign and a toast. Six interiors (Home, Mail
  Centre, SecureBank, Nexus Corp, City Hospital, Power Plant) with the key
  objects from GAME_PLAN §3 as interactables.
- **Enable3D leftovers on a scene switch** (`engine/enable3dCleanup.js`): its
  renderer, resize listener, `<style>` tag, Ammo world and GPU resources are
  freed when a scene shuts down.
- **HUD** (`ui/Hud.jsx`): the three meters, location + objective line, phone
  button with unread badge. No `backdrop-blur` (it cost up to 16 fps on an
  integrated GPU).
- **Phone** (`ui/Phone.jsx`, `store/phoneStore.js`): Messages, Calls,
  Authenticator, Map, Cyber Buddy; opening it releases the pointer and freezes
  input without pausing.
- **Ambient NPCs** (`systems/npc.js`, tested): pavement loops with pauses, culled
  beyond 70 m. Low preset: 5 NPCs, medium / high: 8.
- **CC0 models** (`docs/ASSETS.md`): 6 Kenney packs → 27 meshopt-compressed GLBs
  (1.1 MB) with `npm run assets` (`scripts/optimize-assets.mjs`,
  `scripts/assets.config.mjs`). `assets/ModelLibrary.js` loads them,
  `assets/fit.js` (tested) fits each to its placeholder's size and pivot.
  - Player: rigged character, idle / walk / run blended by speed
    (`systems/animationBlend.js`, tested) with playback rate matched to speed.
  - Street: trees, lamps, benches, bins, café tables and parasols, five car
    types: one `InstancedMesh` per mesh per model.
  - NPCs: six character variants, one skinned clone each, animation skipped
    while culled. Staff in interiors idle.
  - Interiors: desks, chairs, monitors, laptops, sofa, bed, shelves, plants,
    instanced per model.
  - Every model is optional: a missing or broken one falls back to its
    placeholder prefab. The game runs with an empty `public/models/`.
- **Quality**: auto never picks "high" on integrated GPUs (UHD 630: high ≈ 25
  fps, medium ≈ 48 fps).

## Measured (dev build, Chrome under automation, MacBook, 1568×777, auto preset)

| Scene | Draw calls | Triangles | FPS |
|---|---|---|---|
| Street, looking down the road | 86 | 27.7k | 48 |
| Street, at the café | 37–47 | 19–21k | 48 |
| Home | 34 | 2.5k | 46–48 |
| Mail Centre | 20 | 2.7k | 48 |

All well inside the budget (< 150 draw calls, < 300k triangles). FPS under
browser automation reads lower than normal use (sprint-3: same cap).

## How to run

```bash
cd client/fyp-f25-cybersecurity-game
npm install
npm run dev            # http://localhost:5173/play (sign in first)
npm run lint && npm run build && npm test

# Only to rebuild the models (packs from docs/ASSETS.md in assets-src/):
npm run assets
```

## API changes

None.

## Known issues

- Buildings are still box blockouts with window panels; ATM, parking meter,
  router, counters, kiosks, wall screens, server racks, hospital beds, pumps,
  badge reader, HMI consoles, turbines, pipes and gauges are placeholders.
  Kenney City Kit (Industrial) and Space Station Kit would cover most of them.
- The Kenney bench is a short two-seater (0.85 m wide).
- Parasols, trees and NPCs have no camera collider: at the café the camera can
  sit inside a parasol canopy.
- NPCs walk through props and the player (no NPC physics).
