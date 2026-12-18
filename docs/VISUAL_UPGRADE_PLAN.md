# CyberCity visual upgrade plan

**Goal:** move CyberCity from a toy-like, flat-coloured blockout to a grounded,
**stylised-realistic** city: believable materials, light and proportions, while
keeping the pinned engine (Phaser 3.90 + Enable3D 0.26.1 + three 0.171), the
performance budget (60 fps desktop / 30 fps phone, < 150 draw calls, < 300k
triangles) and the CC0-only asset rule.

Before/after screenshots: `docs/img/visual/before/` and `docs/img/visual/after/`,
taken by `e2e/tests/visual.spec.js` (`SHOTS=<folder>`).

## 1. What makes it look like a cartoon today (audit)

| Area | Today | Why it reads as "cartoon" |
|---|---|---|
| Rendering | `MeshLambertMaterial` everywhere, no tone mapping, no environment light, flat hemisphere + sun | No highlights or reflections; colours look like plastic; dark areas are flat grey |
| Materials | Flat colours, no textures. `StaticBatch` even drops UVs | Every surface is one paint colour: walls, road, floor and grass have no texture at all |
| Characters | Kenney **Mini Characters**: big-head chibi proportions | The first thing the player sees, and the strongest toy signal |
| Cars | Kenney Car Kit: rounded toy cars in candy colours | Toy-like |
| Road | One grey plane, a white dashed line, a 12 cm kerb box | No asphalt, no edge lines, crossings, drains, signals or signs |
| Ground | One bright green box to the horizon, cone trees | Not a city: no blocks behind the street, no skyline |
| Buildings | Pastel boxes with dark rectangles as windows, a brown door slab, a teal awning | No frames, sills, ledges, roofs, shopfronts or signage. The tower's flat sides fill the screen |
| Labels | Floating dark "pill" sprites with the building name | Debug-UI look instead of real signs |
| Doors | Bright blue/green transparent circles on the floor | Debug-UI look |
| Interiors | Flat-colour floor and walls, **no ceiling** (navy void above), no windows, no lights | Reads as a stage set; nothing hints at a real room |
| UI shell | Clean dark UI, but branded "CyberGame / Training Platform"; HUD panels are plain | Inconsistent brand; the HUD doesn't match a modern game |

Measured (SwiftShader, `high`): street 31 draw calls / 17k triangles; aerial
78 / 25k; interiors 27–59 / 2–9k. **There is a lot of headroom** under the
150 / 300k budget.

## 2. Art direction

- **Stylised realism.** Real-world proportions and photographic CC0 materials
  (asphalt, brick, plaster, concrete, tiles, wood), with low-poly geometry.
  Think "clean city sim", not "toy box".
- **Pakistani urban context.** Plastered and brick façades in warm sand and
  off-white tones, rooftop water tanks, parapets, shop signboards, wall-mounted
  AC units, solar panels. Overhead power lines are optional. No real brands.
- **Palette.** Muted, warm daylight; saturation reserved for signage, plants and
  gameplay cues (alerts stay the brightest thing on screen).
- **Light.** Late-morning sun, filmic tone mapping (ACES), sky-based ambient
  light, soft shadows; interiors lit by their own ceiling panels.
- **Readability over realism.** Interactables, doors and alerts must stay easy
  to spot, and they never rely on colour alone (accessibility rules unchanged).

## 3. Technical approach

### 3.1 Rendering foundation (`src/game/render/`)
- `renderer.js`: ACES filmic tone mapping, sRGB output and exposure per scene.
  Shadows on `medium` too (1024 px), on `high` at 2048 px.
- `environment.js`: three's `Sky` shader outdoors, with a PMREM environment map
  baked once from it (reflections and ambient light). `RoomEnvironment` indoors.
  Fog colour matched to the horizon.
- `materials.js`: one material factory. `MeshStandardMaterial` on
  medium/high, `MeshLambertMaterial` (with the same maps) on low/phone. Shared,
  cached materials keyed by name, so merged meshes stay few.
- `textures.js`: loads CC0 textures from `public/textures/` (colour, normal,
  roughness), sets wrapping/anisotropy, caps sizes on phones and falls back to a
  flat colour when a file is missing (same rule as the models).
- **World-space UVs** in `StaticBatch` (box mapping in metres), so merged geometry
  keeps textures tiling at the right real-world scale. The UV maths is a pure,
  unit-tested function.
- **Blob shadows** (instanced soft decals) under characters and cars when shadow
  maps are off (low/phone).

### 3.2 Roads and ground (`scenes/city/street.js`)
- Asphalt road with a normal map; solid white edge lines, a dashed centre line
  and stop lines; **zebra crossings** at three junction points.
- Raised kerbs (15 cm, bevelled) and concrete paving slabs. Drains, manholes,
  bollards at the crossings.
- **Traffic lights** at the crossings (emissive heads cycling slowly, under
  3 Hz), road signs, modern street lamps with emissive heads.
- Ground: the green field is replaced by city blocks. Behind each frontage row
  sit back streets, low-detail **filler buildings** (merged, instanced windows)
  and a distant skyline ring, so the horizon reads as a city. Planting strips
  use grass and soil textures; trees stay instanced.

### 3.3 Buildings (`scenes/city/facades.js`)
A façade generator turns each `LOCATIONS` entry into a building in its own
style. The layout maths is pure and tested; the meshes are merged per material.

| Location | Style |
|---|---|
| Home | 3-storey plastered house: balconies with railings, a gate, rooftop water tank, AC units |
| Daily Grind Café | brick ground floor with a glazed shopfront, signboard, awning, terrace |
| Mail Centre | civic block: concrete bands, a loading bay, a postal sign |
| SecureBank | stone-clad, with columns at the entrance, glass doors and the ATM lobby |
| Nexus Corp | glass curtain-wall tower with mullions, a lobby canopy and a rooftop plant room |
| City Hospital | white render, a red-cross sign, an ambulance canopy, ward windows |
| Power Plant | industrial shed (corrugated metal), chimney stacks, transformers, a security fence |

Common parts: window modules (frame, glass with environment reflection, sill;
instanced), floor ledges, cornice, parapet, ground-floor plinth, entrance with
steps and a lit doorway. Rooftops get water tanks, AC units, solar panels and
antennas. **Building names become real signboards** (canvas text on the façade)
instead of floating sprites. The "Locked" state becomes a shutter or gate on the
door, plus a small lock sign, so it is never colour alone.

### 3.4 Characters and vehicles
- Replace Kenney Mini Characters with **Quaternius CC0 animated people**
  (Ultimate Animated Character Pack + Animated Men/Women, via Poly Pizza): adult
  proportions, 1.2–4k triangles each.
- The asset pipeline gains `clips` (rename `CharacterArmature|Walk` →
  `walk`, etc.), `recolor` (skin and hair tones for a Pakistani city, staff
  uniforms) and a measured `clipSpeed` per model so feet don't slide.
- Player: the casual character. Six NPC variants (men and women, office and
  casual clothes) plus staff (worker / suit).
- Replace Kenney cars with **Quaternius cars** (sedan, SUV, pickup, sports car),
  tinted in realistic paint colours (white, silver, black, maroon, dark blue).

### 3.5 Interiors (`scenes/interiors/shell.js`)
- Textured floors per room (wood at home, tiles in the mail centre and bank,
  carpet tiles in the office, vinyl in the hospital, epoxy concrete in the plant);
  plastered walls with skirting; feature walls.
- **Ceilings** with light panels (emissive) and a couple of real point lights per
  room; windows on side walls with bright "daylight" panes; door frames.
- Upgraded furniture materials; extra set dressing (wall art, clocks, signage,
  noticeboards, cable trays, safety signs in the plant).
- Exit marker: a lit door frame and an "EXIT" sign, not a green disc.

### 3.6 UI and UX
- One brand: **CyberCity** everywhere (sidebar says "CyberGame" today).
- Design tokens: surface, elevation, accent and status colours, radius and
  spacing, used by the HUD, overlays and the app shell.
- HUD: compact glass panels; meters with icon, value and a "Low" state; an
  objective card with the location badge; a contextual prompt with a key glyph.
- World markers: soft pulsing ring (under 3 Hz, off with reduced motion) for
  doors and interactables, replacing the flat discs.
- Loading card and dashboard polish (location cards with art, progress per
  location).

### 3.7 Performance guardrails
- Merge static geometry per material; instance windows, lamps, trees, cars and
  rooftop props.
- Phone/low: Lambert materials, no shadow maps (blob shadows), half-size
  textures, filler buildings without windows, a shorter skyline.
- Check every scene with `?fps=1` against < 150 draw calls and < 300k
  triangles; record the numbers in the sprint note.

## 4. Phases

| # | Scope | Done when |
|---|---|---|
| V0 | Renderer, environment, materials, textures, world UVs, blob shadows | All scenes render with tone mapping and IBL; tests for UVs and the material choice |
| V1 | Roads, kerbs, paving, crossings, signals, signs, lamps, city blocks, skyline | Street screenshots read as a city street |
| V2 | Façade generator and seven distinct buildings, signboards, locked shutters | Every location recognisable without its label |
| V3 | Quaternius characters (player, NPCs, staff) and cars through the pipeline | No Kenney Mini Characters or Car Kit models left in the manifest |
| V4 | Interior shell (floors, walls, ceilings, lights, windows) and per-room dressing | All six interiors have ceilings, lighting and textures |
| V5 | UI: brand, tokens, HUD, markers, loading and dashboard polish | Lint and build pass; keyboard and colour-safe rules still hold |
| V6 | Performance pass, before/after screenshots, ASSETS.md credits, sprint note | Budget met on `high` and `phone`; all tests green |

**Status (sprint-13): V0–V6 done.** See [sprint-13.md](sprint-13.md) for what
changed, the measured draw calls and the before/after screenshots.

## 5. Risks

| Risk | Mitigation |
|---|---|
| PBR is slower on integrated GPUs and phones | Lambert on low/phone with the same maps; `auto` keeps picking medium on integrated GPUs |
| Download size grows | 1K textures as compressed JPG (~150 KB each), phone cap 512 px; Quaternius GLBs through meshopt |
| New rigs break animation blending | Clip renaming in the pipeline; `CharacterAnimator` unchanged; placeholder fallback kept |
| Gameplay positions (doors, ATM, meter, staging props) | Building footprints, door points and interactable spots stay exactly where `cityLayout.js` puts them |
| Screenshots on SwiftShader differ from a real GPU | Used for composition only; fps measured on real hardware later |
