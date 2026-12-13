# Repo audit — start of CyberCity (Phase 0)

Date: 2026-12-14 · Branch: `feature/cybercity` · Base: `main` @ `ded1b9d`

Verdicts: **Keep** (unchanged), **Extend** (keep and build on), **Replace**
(superseded by a CyberCity part in the named phase), **Delete** (remove; phase
noted).

## Baseline checks

| Part | Command | Result |
|---|---|---|
| Web client | `npm run lint` | Pass — 0 errors, 3 warnings (`only-export-components` in `game/world/Environment.jsx` ×2, `game/world/WorldStage.jsx`) |
| Web client | `npm run build` | Pass — single 2,228 kB JS chunk (626 kB gzip), Vite chunk-size warning |
| Web client | tests | None exist yet (Vitest arrives in Phase 1) |
| Server | `npm test` | Pass — 39/39 |
| AI service | `ruff check .` | Pass |
| AI service | `pytest` | Pass — 8/8, 1 Starlette `TestClient` deprecation warning |
| Mobile | — | No lint, build or test scripts |

Unrelated issues recorded, not fixed: the bundle-size warning, the 3 lint
warnings (they disappear when the R3F stage is retired in Phase 6), the
pytest warning, and no mobile checks in CI.

## Root

| Path | Verdict | Reason |
|---|---|---|
| `README.md` | Extend | Rewritten with CyberCity architecture, controls, screenshots in Phase 10 |
| `SETUP_GUIDE.md` | Extend | Add Phaser/asset/Groq/WebView setup as phases land; full rewrite Phase 10 |
| `LICENSE` | Keep | MIT |
| `.gitignore` | Extend | Add generated/raw asset folders when the asset pipeline lands (Phase 2) |
| `firebase.json` | Keep | Points to `firebase/` rules and indexes |
| `.github/workflows/ci.yml` | Extend | Add Vitest (Phase 1), Playwright (Phase 10); consider a mobile job (Phase 9) |
| `FYP_Phase 01_Final Documentation (1).pdf` | Keep | Phase 1 report; reference for Phase 2 doc updates. Consider moving into `docs/` |
| `CyberCity phase prompts (ROSES).pdf` | Keep (untracked) | Phase prompts; the design itself is now in `docs/GAME_PLAN.md` |
| `CLAUDE.md`, `docs/GAME_PLAN.md`, `docs/AUDIT.md` | Keep | New in Phase 0 |
| `docs/sprint-0..2.md` | Keep | History; CyberCity notes continue at sprint-3 |

## Web client — `client/fyp-f25-cybersecurity-game/`

| Path | Verdict | Reason |
|---|---|---|
| `package.json` | Extend | Add pinned `phaser@3.90.0`, `@enable3d/phaser-extension@0.26.1`, `three@0.171.0`, zustand, vitest (Phase 1). Current `three@^0.187.0` conflicts with Enable3D's peer pin |
| `vite.config.js` | Extend | Vitest config, ammo.js assets, code splitting for the game chunk |
| `.oxlintrc.json`, `index.html`, `main.jsx`, `index.css` | Keep | Shell setup |
| `src/App.css` | Delete (Phase 1) | Not imported anywhere |
| `src/App.jsx` | Extend | Add protected `/play` route (Phase 1); drop `/mission` and `/world` routes when MissionRunner retires (Phase 6) |
| `src/context/*`, `src/hooks/useAuth.js`, `src/routes/*` | Keep | Auth and route guards still used by the shell |
| `src/components/LoadingScreen.jsx` | Keep | Used by route guards |
| `src/components/AIChatWidget.jsx` | Replace (Phase 8) | Becomes the Cyber Buddy phone app; its API client logic can be reused |
| `src/services/firebase.js` | Keep | Client SDK init |
| `src/services/apiService.js` | Extend | Add world-state, director, mini-game and pool calls |
| `src/services/scoreService.js` | Delete (Phase 1) | Client-side scoring; only imported by the unused `CorporateMission.jsx` / `HealthcareMission.jsx` |
| `src/utils/level.js` | Keep | Level display on dashboard and profile |
| `src/utils/loginLockout.js` | Keep | Login UI lockout |
| `src/pages/auth/*` | Keep | Login, register |
| `src/pages/player/PlayerDashboard.jsx` | Extend | Hard-coded `/world/phishing`, `/world/banking` cards → "Play CyberCity" entry and world progress |
| `src/pages/player/MissionsPage.jsx` | Replace (Phase 4–6) | Old mission catalogue; becomes world/location progress as missions retire; history kept on profile |
| `src/pages/player/LeaderboardPage.jsx` | Extend | Reads `users` directly; move to a leaderboard projection and hide suspended players |
| `src/pages/player/ProfilePage.jsx` | Extend | Add stars per location, upgrades, attempt history for retired missions |
| `src/pages/admin/AdminDashboard.jsx` | Extend | Analytics charts (Phase 9) |
| `src/pages/admin/AdminUsers.jsx` | Keep | User management + audit log |
| `src/pages/admin/AdminScenarios.jsx` | Extend | Variant pool generate/review/approve with in-game preview (Phase 8) |
| `src/game/MissionRunner.jsx` | Replace (Phase 6) | Legacy server-driven mission player; keeps working until each mission moves into the world |
| `src/game/viewers/*` | Extend | Email, webpage, SIEM, access viewers reused as in-world terminal screens (Phases 5–6) |
| `src/game/world/*` (R3F `WorldStage`, `Environment`, `Characters`) | Replace | Moved to `src/game/legacy-stage/` in Phase 1; deleted with `@react-three/*` in Phase 6 |
| `src/game/scenes/PhishingMission.jsx` | Delete (Phase 1) | Not routed; superseded by MissionRunner |
| `src/game/scenes/BankingMission.jsx` | Delete (Phase 1) | Not routed; superseded by MissionRunner |
| `src/game/scenes/CorporateMission.jsx` | Delete (Phase 1) | Not routed; scores on the client via scoreService |
| `src/game/scenes/HealthcareMission.jsx` | Delete (Phase 1) | Not routed; scores on the client via scoreService |
| `README.md` (client) | Keep | Points to root docs |

## Server — `server/`

| Path | Verdict | Reason |
|---|---|---|
| `app.js`, `index.js`, `lib/`, `middleware/*` | Extend | Mount new world/director routes; auth and validation reused |
| `content/missions.js` | Replace (Phases 4–6) | Items become variants in `content/scenarios/<location>.js`; kept until each mission retires so history still resolves |
| `content/scenarioSchema.js` | Extend | Zod schemas for D/T/I/M defence types (Phase 3) |
| `content/badges.js` | Extend | Add CyberCity badges (stars, streaks, locations) |
| `services/scoring.js` | Extend | Stars, consequence maths, mini-game validation |
| `services/attemptService.js` | Extend | Scenario attempts, `/minigame` results, world-state writes |
| `services/scenarioService.js` | Extend | Becomes the `scenarioPool` draft/approve service (Phase 8) |
| `services/aiClient.js` | Extend | Variants endpoint, Groq provider passthrough |
| `services/adminUserService.js`, `firebaseAdmin.js` | Keep | Working as is |
| `routes/attemptRoutes.js` | Extend | Add `POST /:id/minigame` |
| `routes/missionRoutes.js` | Replace (Phase 6) | Legacy catalogue; superseded by `/api/world/state` + `/api/director/next` |
| `routes/adminScenarioRoutes.js` | Extend | Pool endpoints, approve/reject, audit logging |
| `routes/chatRoutes.js` | Extend | Cyber Buddy context, cache, per-user limit |
| `routes/adminRoutes.js`, `badgeRoutes.js`, `userRoutes.js`, `contentRoutes.js` | Keep | Working; `contentRoutes` may fold into pool routes in Phase 8 |
| `scripts/setAdminClaim.js` | Keep | Admin bootstrap |
| `test/*` | Extend | Add director, schema, mini-game, consequence tests |
| `.env.example` | Extend | New config only as placeholders |

## AI service — `ai-service/`

| Path | Verdict | Reason |
|---|---|---|
| `app/main.py` | Extend | Add `POST /v1/scenarios/variants` (Phase 8) |
| `app/providers.py`, `app/config.py` | Extend | `AI_PROVIDER=groq\|openai\|none`, base URL, model, 429 backoff, limiter |
| `app/models.py` | Extend | Pydantic models mirroring the scenario schema |
| `app/fallbacks.py`, `app/security.py` | Keep | Fallbacks and internal-key check reused |
| `tests/*` | Extend | Mocked provider: valid, invalid, 429, unsafe |
| `requirements*.txt`, `pyproject.toml` | Keep | `requirements-ml.txt` (numpy/pandas/sklearn) is not imported by app code yet; keep for the optional ML track |
| `.env.example` | Extend | Groq variables |

## Firebase — `firebase/`

| Path | Verdict | Reason |
|---|---|---|
| `firestore.rules` | Extend | Keep `worldState` server-only; close `scenarioPool` to clients; add rules for study results (Phase 10) |
| `firestore.indexes.json` | Extend | Indexes for analytics and pool queries |

## Mobile — `mobile/`

| Path | Verdict | Reason |
|---|---|---|
| `App.js`, `index.js`, `app.json`, `package.json` | Extend | Add `react-native-webview`, `expo-screen-orientation` (Phase 9) |
| `src/context/AuthContext.js`, `src/services/firebase.js` | Extend | Token handoff to the WebView |
| `src/navigation/*` | Extend | Missions tab opens `GameScreen` |
| `src/screens/Login/Register/Dashboard/Leaderboard/ProfileScreen.js` | Keep | Native account screens stay |
| `src/screens/MissionsScreen.js` | Replace (Phase 9) | Becomes the GameScreen entry |
| `src/screens/PhishingMissionScreen.js` | Delete (Phase 9) | Client-scored old mission |
| `src/screens/BankingMissionScreen.js` | Delete (Phase 9) | Client-scored old mission |
| `src/screens/CorporateMissionScreen.js` | Delete (Phase 9) | Client-scored old mission, not routed |
| `src/screens/HealthcareMissionScreen.js` | Delete (Phase 9) | Client-scored old mission, not routed |
| `src/services/scoreService.js` | Delete (Phase 9) | Writes scores from the client; Firestore rules already reject it |
| `CLAUDE.md`, `AGENTS.md`, `.claude/settings.json` | Keep | Expo v56 guidance for agents |

## Summary lists

**Delete:** `src/game/scenes/` (4 files), `src/services/scoreService.js`,
`src/App.css` (Phase 1); `src/game/legacy-stage/` and `@react-three/*`
(Phase 6); mobile old mission screens ×4 and `mobile/src/services/scoreService.js`
(Phase 9).

**Replace:** R3F `src/game/world/` → Phaser + Enable3D engine (Phases 1–2,
removed Phase 6); `MissionRunner.jsx` + `routes/missionRoutes.js` +
`content/missions.js` → world scenarios, Director and `/api/world/state`
(Phases 3–6); `MissionsPage.jsx` → world progress (Phases 4–6);
`AIChatWidget.jsx` → Cyber Buddy phone app (Phase 8); mobile `MissionsScreen.js`
→ `GameScreen` (Phase 9).
