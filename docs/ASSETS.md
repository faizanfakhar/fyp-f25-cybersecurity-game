# Assets and credits

All 3D models in CyberCity are **CC0 (public domain)** packs by **Kenney**
(www.kenney.nl). Credit is not required by the licence; we give it anyway.

| Pack | Version | Used for | Link |
|---|---|---|---|
| City Kit (Commercial) | 2.1 | café parasols | https://kenney.nl/assets/city-kit-commercial |
| City Kit (Suburban) | 2.0 | street trees | https://kenney.nl/assets/city-kit-suburban |
| City Kit (Roads) | — | street lamps | https://kenney.nl/assets/city-kit-roads |
| Car Kit | 3.1 | 5 parked car types | https://kenney.nl/assets/car-kit |
| Furniture Kit | — | bench, bin, café table, desk, chair, monitor, laptop, sofa, bed, shelf, plant | https://kenney.nl/assets/furniture-kit |
| Mini Characters | — | player, 6 townspeople, staff (idle / walk / sprint clips) | https://kenney.nl/assets/mini-characters |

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
