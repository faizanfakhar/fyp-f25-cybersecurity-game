# Sprint 13 — Visual upgrade: from cartoon to stylised realism

Branch `feature/cybercity`. Commits `74b5e6b` … (this note). Follows the plan in
[VISUAL_UPGRADE_PLAN.md](VISUAL_UPGRADE_PLAN.md) (phases V0–V6). No gameplay,
scoring or API changes: every door, interactable, staging prop and NPC lane is
where it was.

Before / after screenshots (same camera shots, `high` quality, SwiftShader):
`docs/img/visual/before/` and `docs/img/visual/after/`.

## What changed

**Rendering foundation** (`src/game/render/`)
- ACES filmic tone mapping, sRGB output, three's Sky shader baked to a PMREM
  environment map (background + image-based light outdoors), RoomEnvironment
  indoors (`environment.js`). Lighting values per indoor/outdoor and tier in
  `LIGHTING`.
- One material factory (`materials.js`): `MeshStandardMaterial` on
  medium/high, `MeshLambertMaterial` on low/phone, cached by a spec key
  (`color, surface, uvScale, rough, metal, emissive, glow, opacity, …`).
- 16 CC0 Poly Haven surface textures (`npm run textures`, 1.5 MB) applied with
  world-space box-projected UVs (`uv.js`), so merged geometry tiles at real
  scale. `detailOnly` keeps a texture's relief without its colour (clean paint).
- Blob contact shadows (one instanced quad) when shadow maps are off.

**City** (`src/game/scenes/city/`)
- `cityPlan.js` (pure, tested): seeded frontage lots with 2 m alleys between
  the seven locations, back blocks, a skyline ring, crossings, signal poles,
  parked-car spots, building-body placement.
- `facades.js`: a façade generator with ten styles (house, café, civic, bank,
  tower, hospital, industrial, shop-house, apartment, low office): plinths,
  floor ledges, framed and grilled windows, balconies, AC units, water tanks,
  parapets, solar panels, canopies, columns, shop shutters.
- `street.js`: textured asphalt, kerbs, paved footpaths and forecourts, a back
  lane, dashed/edge lines, zebra crossings with stop lines (traffic keeps
  left), tactile strips, drains and manholes, modern LED lamps, traffic
  signals (slow cycle, never flashing), bollards, signposts, clustered trees.
- `signs.js`: every signboard is painted into one canvas atlas and merged into
  one mesh (one draw call for all signs).
- `background.js`: blocks and skyline share one painted window texture.
- Locked locations show a closed roller shutter and a "🔒 Locked" plate.

**Characters and cars** (`scripts/`)
- Quaternius CC0 people (player, six townspeople, staff) and cars replace the
  Kenney chibi characters and toy cars.
- The asset pipeline renames clips to the game's names, recolours skin and
  hair (South Asian tones), resamples keyframes, records each rig's walk/run
  speed measured from the foot bones (`clipSpeed`, used by
  `CharacterAnimator`, so feet do not slide) and bakes material colours into
  vertex colours (`bakeColors.mjs`): one draw call per person, two per car
  (body paint is tinted per car). Models: 9.1 MB source → 1.6 MB shipped.
- Furniture recoloured to real wood, fabric and metal tones.

**Interiors** (`src/game/scenes/interiors/shell.js`, pure, tested)
- Per-room floors (wood, stone, tiles, laminate, concrete), painted plaster
  walls, wainscot and dado rail, skirting, cornice, framed daylight windows, a
  door frame and a lit "EXIT ➜ Street" sign.
- A face-down ceiling (invisible from above, so the follow camera still sees
  in) with flush light panels, high-bay lamps in the plant, two point lights
  per room.
- Detailed counters, kiosks, rugs, hospital beds, server racks, parcels, ATM
  and parking meter (same footprints and skimmer attachment points).

**UI**
- "CyberGame / Training Platform" renamed CyberCity across the app shell.
- HUD: layered panels with tracked labels and glowing meter bars (still no
  backdrop blur: it cost up to 16 fps on integrated GPUs).
- Phone: bezel, notch, status bar (fictional carrier) and gradient app tiles.
- Door pads: a painted ring that breathes at 0.38 Hz, still under reduced
  motion.

**Fixes found on the way**
- Building body colliders were placed toward the road (player fell through at
  spawn); now `bodyCenter()` in `cityPlan.js`, with a test.
- Orphaned animation keyframes of dropped clips were shipped in every GLB.

## Measured (dev stats overlay, SwiftShader, 1280×800)

Draw calls and triangles include the shadow-map pass on `high`.

| Scene | Before | After `high` | After `phone` |
|---|---|---|---|
| Street, long view | 31 calls / 17k tris | 111–124 / 215k | 74–92 / 193k |
| Street, aerial | 78 / 25k | 123 / 216k | — |
| Interiors | 27–59 / 2–9k | 29–57 / 7–22k | 42 / 22k (bank) |

All within the budget (< 150 draw calls, < 300k triangles). fps in
SwiftShader (software WebGL) is meaningless; real-hardware fps is still to be
measured (KNOWN_ISSUES "Still to verify").

## How to run

```bash
cd client/fyp-f25-cybersecurity-game
npm run textures      # only to re-download the Poly Haven textures
npm run assets        # only to rebuild public/models from assets-src/
npm run dev
```

Screenshots (needs the Firebase emulators, like the e2e suite):

```bash
cd e2e
SHOTS=../docs/img/visual/after SHOTS_ONLY=street,ui SHOTS_QUALITY=high \
  npx firebase --config ../firebase.json --project demo-cybercity \
  emulators:exec --only auth,firestore "npx playwright test visual"
```

`SHOTS_ONLY` takes `ui`, `street` or interior scene keys (`HomeScene`,
`BankScene`, …); `SHOTS_QUALITY` takes `phone`, `low`, `medium` or `high`.
The spec is skipped when `SHOTS` is unset, so CI is unaffected.

## Tests

- Client: 248 Vitest tests (new: city plan determinism and overlaps, alleys,
  crossings, signal and lamp spacing, UV projection, material keys, lighting,
  sign-atlas packing, façade colliders off the doorway, building colliders
  behind the building line, interior dressing), lint clean, build OK.
- Server: 172 tests, unchanged.
- e2e: 5 passed (+1 screenshot spec, skipped without `SHOTS`).

## Follow-up: review fixes

Checked on real hardware and at phone sizes after the upgrade:

- **Auto quality on integrated GPUs.** On an Intel UHD 630 the street ran at
  24 fps on medium (PBR) and 48 fps on low; `auto` picked medium. It now picks
  low on integrated GPUs (`engine/quality.js`). Apple M-series GPUs are not
  matched and still get high.
- **Captions over the evidence.** On a 412 px-tall screen the sound captions
  sat on top of the SMS being judged. Inside an encounter card they now show
  at the card's top (`CardCaptions`), and the floating ones step aside.
- **Short landscape screens (≤ 480 px tall).** The start card lists the
  controls in two columns and fits without scrolling at 780×360; Cyber Buddy
  shows all four suggested questions (compact chips, one-line notice) and an
  empty chat no longer scrolls past its greeting.
- **Tree canopies blocking the camera.** The canopy between the camera and
  the player is hidden (`player/occlusion.js`, unit tested; canopies are a
  separate instanced prefab, same draw calls).
- **Expo WebView bridge**, simulated in Playwright with an emulator token:
  ready/nonce, forged and wrong-nonce messages ignored, no token in any URL,
  touch controls and the phone preset chosen automatically, pause/resume,
  back (close phone → pause → exit), a full Home attack, fps stats to the
  app, and signing out. Real-device checks remain open (KNOWN_ISSUES).

Client tests: 253 (new: occlusion maths, caption hosts, integrated-GPU
quality cases).

## API changes

None.

## Known issues

New entries V8–V11 in [KNOWN_ISSUES.md](KNOWN_ISSUES.md): quality changes
apply on the next scene load; PBR cost on integrated GPUs/phones not yet
measured on hardware; ceilings are hidden when the camera rises above them;
façade detail is the largest share of street triangles.
