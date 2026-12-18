# Appendix A: Asset credits

## 3D models

All 3D models are **CC0 (public domain)** packs by **Kenney** (www.kenney.nl).
Credit is not required by the licence; it is given anyway.

| Pack | Used for | Link |
|---|---|---|
| City Kit (Commercial) 2.1 | café parasols | https://kenney.nl/assets/city-kit-commercial |
| City Kit (Suburban) 2.0 | street trees | https://kenney.nl/assets/city-kit-suburban |
| City Kit (Roads) | street lamps | https://kenney.nl/assets/city-kit-roads |
| Car Kit 3.1 | parked cars | https://kenney.nl/assets/car-kit |
| Furniture Kit | furniture, monitors, laptop, plants | https://kenney.nl/assets/furniture-kit |
| Mini Characters | player, townspeople, staff | https://kenney.nl/assets/mini-characters |

Buildings, ATMs, routers, HMI consoles and other props are low-poly prefabs
built in code (`scenes/kit/prefabs.js`). Models are compressed with
glTF-Transform and meshopt (`npm run assets`).

## Audio

No audio files are used. Music, ambience and sound effects are synthesised
with the Web Audio API (`src/game/audio/`, `src/game/minigames/sfx.js`); voice
notes use the browser's speech synthesis.

## Software

| Library | Licence |
|---|---|
| Phaser 3.90.0 | MIT |
| @enable3d/phaser-extension 0.26.1 | LGPL-3.0 |
| three.js 0.171.0 | MIT |
| ammo.js (via Enable3D) | zlib |
| React, React Router, Zustand, Recharts, Vite, Tailwind CSS | MIT |
| Express, Zod, Firebase SDKs | MIT / Apache-2.0 |
| FastAPI, Pydantic, OpenAI Python SDK | MIT / Apache-2.0 |
| Expo, React Native, react-native-webview | MIT |
| Playwright | Apache-2.0 |

**TODO:** confirm each licence against the installed version's package metadata before submission.

## Content

All people, banks, couriers, companies, hospitals and plants in the scenarios
and quiz are fictional. Phone and account numbers are placeholders.
