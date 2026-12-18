# Design diagrams (Mermaid source)

Render at https://mermaid.live and export PNG or SVG at 2×. Names match the code
so the figures can be checked against the repository.

## Figure: System architecture

```mermaid
flowchart LR
  subgraph Devices
    B[Web browser]
    E[Expo app<br/>react-native-webview]
  end
  subgraph Web["Web client (Firebase Hosting)"]
    UI[React 19 shell<br/>pages · HUD · phone · overlays]
    BUS((EventBus +<br/>Zustand stores))
    GAME[Phaser 3.90 + Enable3D<br/>3D city · interiors · 2D mini-games]
    AUD[Web Audio<br/>music · ambience · sfx]
    UI <--> BUS <--> GAME
    BUS --> AUD
  end
  subgraph API["Express 5 API (Render)"]
    R[Routes + Zod validation<br/>verifyToken · requireAdmin]
    S[Services: worldService · director ·<br/>encounterRules · shop · study ·<br/>analytics · variantPool · buddy]
    R --> S
  end
  subgraph AIS["AI service (Render, internal)"]
    F[FastAPI: /v1/scenarios/variants<br/>/v1/buddy · /v1/tips]
    SAFE[safety filter · Pydantic validation · fallbacks]
    F --> SAFE
  end
  FA[Firebase Auth]
  FS[(Cloud Firestore<br/>rules: no client writes<br/>to scored fields)]
  LLM[Groq / OpenAI]

  B --> Web
  E -- loads /play, token over bridge --> Web
  UI -- email/password --> FA
  UI -- ID token + choices --> R
  S -- Admin SDK --> FS
  UI -. own profile, read .-> FS
  S -- internal key --> F
  F --> LLM
```

## Figure: Component diagram (web client)

```mermaid
flowchart TB
  subgraph Shell["App shell (React)"]
    Router[App.jsx routes] --> Pages[Login · Register · Dashboard ·<br/>Profile · Leaderboard · Study · Admin]
    Router --> Gate[ProtectedRoute · AdminRoute · StudyGate]
    Sync[SettingsSync] --- Settings[(settingsStore)]
  end
  subgraph Play["/play"]
    PG[PhaserGame.jsx] --> CG[createGame.js]
    CG --> Boot[BootScene] --> City[CityScene]
    City <--> Int[InteriorScene × 6]
    Int --> Inv[InvestigationMode]
    CG --> MG[MiniGameScene × 9]
    PC[PlayerController] --- IC[InputController<br/>keyBindings · touchInput]
    PC --- Cam[ThirdPersonCamera]
    Overlay[GameOverlay] --> HUD[Hud] & Phone[Phone] & Enc[EncounterOverlay<br/>Decision · Dialogue · Investigation ·<br/>MiniGame · FinalAlert · Debrief] & Cap[Captions] & Load[LoadingCard]
    SR[ScenarioRunner] --> APIc[apiService]
    AD[AudioDirector] --> Music[MusicPlayer]
  end
  Bus((EventBus)) --- City & Int & MG & SR & Overlay
  Stores[(session · world · player ·<br/>encounter · phone · caption stores)] --- SR & Overlay & AD
  APIc --> Server[Express API]
```

## Figure: Deployment diagram

```mermaid
flowchart LR
  subgraph Client["Player device"]
    Br[Browser: Chrome / Edge / Firefox<br/>WebGL 2 + WebAssembly]
    App[Android / iOS<br/>Expo app]
  end
  subgraph Google["Google Firebase"]
    Host[Firebase Hosting<br/>static build, SPA rewrite, CDN]
    Auth[Firebase Authentication]
    DB[(Cloud Firestore)]
  end
  subgraph Render["Render (free tier)"]
    Api[cybercity-api<br/>Node 22 · Express 5]
    Ai[cybercity-ai<br/>Python 3.12 · FastAPI · uvicorn]
  end
  Groq[Groq API]
  GH[GitHub + Actions CI<br/>lint · unit · e2e on emulators]

  Br -- HTTPS --> Host
  App -- WebView HTTPS --> Host
  Br -- HTTPS REST --> Api
  Br -- HTTPS --> Auth
  Api -- Admin SDK / gRPC --> DB
  Api -- verify ID tokens --> Auth
  Api -- HTTPS + X-Internal-Key --> Ai
  Ai -- HTTPS --> Groq
  GH -. deploys .-> Render
```

## Figure: Class diagram — game systems

```mermaid
classDiagram
  class WorldScene {
    +location
    +animated[]
    +goTo(sceneKey, data)
    +finishIncomingTransition()
  }
  class CityScene { +enterBuilding(loc) }
  class InteriorScene { +layout; +api() }
  WorldScene <|-- CityScene
  WorldScene <|-- InteriorScene
  class PlayerController { +update(dt) }
  class InputController {
    +keys
    +consumeLook()
    +consumeInteract()
    +requestLock()
  }
  class ThirdPersonCamera { +update(target, look) }
  WorldScene *-- PlayerController
  PlayerController --> InputController
  PlayerController --> ThirdPersonCamera
  class InvestigationMode { +pick(e); +paint(flagged); +update(dt); +destroy() }
  InteriorScene --> InvestigationMode
  class MiniGameScene { +init(data); +showHowTo(); +report() }
  class RouterSetupGame
  class SegmentThePlantGame
  MiniGameScene <|-- RouterSetupGame
  MiniGameScene <|-- SegmentThePlantGame
  class ScenarioRunner {
    +start()
    +arm(location)
    +begin(id)
    +respond(body)
    +finish(result)
    +reconnect()
  }
  class EventBus { +on(event, fn); +emit(event, payload) }
  class encounterStore { phase; armed; active; result; final }
  class AudioDirector { +startAudioDirector() }
  class MusicPlayer { +play(track); +setDuck(level) }
  ScenarioRunner --> EventBus
  ScenarioRunner --> encounterStore
  WorldScene --> EventBus
  AudioDirector --> encounterStore
  AudioDirector --> MusicPlayer
  class worldService {
    +getWorldState(uid)
    +nextEncounter(uid, location)
    +beginEncounter(uid, id)
    +respond(uid, id, body)
    +submitMiniGame(uid, id, result)
  }
  class director { +pickScenario(world, location, rng); +pickVariant() }
  class encounterRules { +evaluateDecision(); +evaluateInvestigation(); +evaluateMiniGame(); +evaluateRecovery(); +stepTalk(); +starsFor(); +applyMeters(); +publicDefence() }
  ScenarioRunner ..> worldService : HTTPS
  worldService --> director
  worldService --> encounterRules
```

## Figure: State diagram — one attack's lifecycle

```mermaid
stateDiagram-v2
  [*] --> Armed: player enters a location<br/>Director picks scenario + variant<br/>(encounter doc status "armed")
  Armed --> Staged: client shows staging props,<br/>phone timer or interactable
  Staged --> Live: trigger fires<br/>(SMS arrives / call rings / object used)
  Live --> Active: player opens it<br/>POST /begin → status "active", startedAt
  Active --> Defence: defence UI<br/>(Decision · Talk · Investigation · Mini-game)
  Defence --> Judging: POST /respond or /minigame
  Judging --> Defence: Talk: next node
  Judging --> Blocked: safe answer / pass score
  Judging --> Recovery: unsafe Decision with a<br/>recovery stage (e.g. #11)
  Recovery --> Contained: recovery mini-game passed
  Recovery --> Breach: recovery failed
  Judging --> Breach: unsafe answer / fail
  Blocked --> Debrief: stars, XP, unlocks
  Contained --> Debrief: reduced damage
  Breach --> Debrief: meters drop, flags added
  Debrief --> [*]: status "done"; Director arms the next
  Armed --> [*]: player leaves before the trigger<br/>(stays armed for the next visit)
```
