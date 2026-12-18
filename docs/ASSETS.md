# Assets and credits

All 3D models in CyberCity are **CC0 (public domain)**: people and cars by
**Quaternius** (downloaded from Poly Pizza), props and furniture by **Kenney**
(www.kenney.nl). Credit is not required by the licence; we give it anyway.

### Quaternius (CC0, via https://poly.pizza/u/Quaternius)

Saved as `assets-src/quaternius/<file>.glb`.

| File | Used as | Notes |
|---|---|---|
| casual-character | player | skin and hair recoloured |
| animated-woman-a, animated-woman-b, man, woman, man-in-suit, woman-casual | townspeople (`char-npc-1…6`) | South Asian skin tones, dark hair, everyday clothes |
| business-man | bank / office / hospital staff | |
| car (×2 sizes), suv, sports-car, pickup | parked cars | body paint tinted per car |

The pipeline renames each rig's clips to the game's names (`idle`, `walk`,
`sprint`, `interact-right`), keeps only those, records the walk / run speed
measured from the foot bones (`clipSpeed`, so feet do not slide) and bakes
material colours into vertex colours so a person is one draw call
(`scripts/bakeColors.mjs`). The Kenney Mini Characters remain usable as a
fallback through `character()` in `assets.config.mjs`.

### Kenney

| Pack | Version | Used for | Link |
|---|---|---|---|
| City Kit (Commercial) | 2.1 | café parasols | https://kenney.nl/assets/city-kit-commercial |
| Furniture Kit | — | bench, bin, café table, desk, chair, monitor, laptop, sofa, bed, shelf, plant | https://kenney.nl/assets/furniture-kit |
| Mini Characters | — | fallback characters (not shipped) | https://kenney.nl/assets/mini-characters |

## Pipeline

```
assets-src/<pack>/          raw zips unzipped here (git-ignored, ~25 MB)
scripts/assets.config.mjs   which model, which key, what size in metres
npm run assets              → public/models/*.glb + manifest.json (committed, ~1.1 MB)
npm run assets -- --check   list missing source files, write nothing
```

`scripts/optimize-assets.mjs` drops unused animation clips, dedupes, welds,
prunes, quantizes and writes meshopt-compressed GLBs (three.js decodes them with
`MeshoptDecoder`). The manifest stores each model's scale and offset so it
matches the size and floor pivot of the placeholder it replaces
(`src/game/assets/fit.js`, unit tested).

To rebuild: download the six zips from the links above, unzip each into
`client/fyp-f25-cybersecurity-game/assets-src/` using the folder names in
`PACK` in `assets.config.mjs`, then run `npm run assets`.

## Surface textures (Poly Haven, CC0)

Photo-scanned PBR textures from **Poly Haven** (https://polyhaven.com), all
**CC0**. `npm run textures` (`scripts/fetch-textures.mjs`, ids in
`scripts/textures.config.mjs`) downloads them through the Poly Haven API,
resizes them to 512 px or 1024 px JPEGs and writes `public/textures/` with a
`manifest.json` of real-world tile sizes and authors (committed, about 1.5 MB).

| Key | Texture | Authors | Source |
|---|---|---|---|
| `asphalt` | Clean Asphalt | Dimitrios Savva | https://polyhaven.com/a/clean_asphalt |
| `paving` | Square Concrete Pavers | Amal Kumar | https://polyhaven.com/a/square_concrete_pavers |
| `grass` | Leafy Grass | Charlotte Baglioni | https://polyhaven.com/a/leafy_grass |
| `concrete` | Concrete Wall 008 | Dario Barresi, Charlotte Baglioni | https://polyhaven.com/a/concrete_wall_008 |
| `plaster` | White Plaster 02 | Rob Tuytel | https://polyhaven.com/a/white_plaster_02 |
| `brick` | Red Brick 03 | Rob Tuytel | https://polyhaven.com/a/red_brick_03 |
| `sandstone` | White Sandstone Blocks 02 | Rob Tuytel | https://polyhaven.com/a/white_sandstone_blocks_02 |
| `facade-tiles` | Rectangular Facade Tiles | Charlotte Baglioni | https://polyhaven.com/a/rectangular_facade_tiles |
| `corrugated` | Corrugated Iron 02 | Jenelle van Heerden, Sergej Majboroda | https://polyhaven.com/a/corrugated_iron_02 |
| `roof` | Concrete Floor 02 | Rob Tuytel | https://polyhaven.com/a/concrete_floor_02 |
| `wood-floor` | Wood Floor | Dimitrios Savva | https://polyhaven.com/a/wood_floor |
| `floor-tiles` | Large Grey Tiles | Rob Tuytel | https://polyhaven.com/a/large_grey_tiles |
| `stone-tiles` | Large Floor Tiles 02 | Rob Tuytel | https://polyhaven.com/a/large_floor_tiles_02 |
| `laminate` | Laminate Floor 02 | Dario Barresi, Charlotte Baglioni | https://polyhaven.com/a/laminate_floor_02 |
| `white-tiles` | Long White Tiles | Jenelle van Heerden, Sergej Majboroda | https://polyhaven.com/a/long_white_tiles |
| `wall-plaster` | Painted Plaster Wall | Amal Kumar | https://polyhaven.com/a/painted_plaster_wall |

Textures are optional too: a material without its texture keeps its flat colour.

## Fallbacks

Every model is optional. `ModelLibrary` returns `null` for a key that is missing
from the manifest or failed to load, and the scene draws the low-poly prefab
from `src/game/scenes/kit/prefabs.js` instead. The game runs with an empty
`public/models/`.

## Still placeholders

Buildings, ATM, parking meter, router, counters, kiosks, wall screens, server
racks, secure door, hospital beds, infusion pumps, badge reader, HMI consoles,
turbines, pipes and gauges. Candidate CC0 packs: Kenney **City Kit
(Industrial)** (Power Plant exterior and machinery) and **Space Station Kit**
(consoles, racks, control panels).

## Audio (Phase 10)

There are **no audio files**. Music, ambience and every sound effect are
synthesised at run time with the Web Audio API, so there is nothing to
download, compress or license:

| What | Where | How |
|---|---|---|
| Music per location (+ an "alert" track for the final attack) | `src/game/audio/music.js` | 4-bar loops: chord pad, bass and arpeggio from a scale per location |
| Ambience (traffic, room tone, ward monitor beeps) | `src/game/audio/AudioDirector.js` | looped brown noise through a low-pass filter, timed beeps |
| Power Plant hum | `src/game/systems/ambience.js` | three low oscillators with a slow wobble |
| UI clicks, phone blip, attack sting, outcome stingers, siren, mini-game sounds | `src/game/minigames/sfx.js` | short enveloped oscillator notes |
| Caller voice in voice notes | browser `speechSynthesis` | the system's own voice; captioned |

Everything plays through one AudioContext shared with Phaser's sound manager,
on music / effects / ambience buses that follow the player's volume settings.
