# Sprint 2 — Data-driven missions, progression, speed scoring

Closes FR-04b, FR-06/06a/06b, FR-07b, FR-08 (speed), NFR-09 (tutorial), NFR-14 (resume).

## What changed

- **One runner for every mission.** `client/.../game/MissionRunner.jsx` renders any mission from
  server data. `mission.kind` (`email | webpage | siem | access`) selects a viewer in
  `game/viewers/`. Route: `/mission/:missionId`.
- **Mission content lives on the server** (`server/content/missions.js`): briefing, pass mark,
  unlock chain, items. Players get a `view` per item; `correctOptionId`, `clues` and
  `explanation` are only returned after that item is answered.
- **Progression.** `tutorial -> phishing -> banking -> corporate -> healthcare`. A mission is
  passed at `passPercent` accuracy (70%, tutorial 60%). Locks are enforced by the API
  (`403` on preview/start), not just hidden in the UI.
- **Scoring.** 100 base points per correct answer plus up to 25 speed bonus (full within 8 s,
  fading to 0 at 30 s). Time is measured by the server; client `timeMs` is stored but ignored.
  Replays pay only the improvement over `users.missionBest.<id>`.
- **Resume.** Starting a mission with an unfinished attempt returns that attempt and its
  answers, so refresh/crash loses nothing.

## API

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/missions` | Catalogue with `locked / unlocked / passed`, best score |
| `GET` | `/api/missions/:id` | Briefing + items (no answers); 403 if locked |
| `POST` | `/api/attempts` | Start or resume |
| `POST` | `/api/attempts/:id/responses` | Answer one item; returns feedback |
| `POST` | `/api/attempts/:id/submit` | Finish; returns result, `passed`, `unlockedMissionId` |

## User document changes

- `completedMissionIds` now means **passed** missions (legacy players keep access).
- `missionBest`: `{ [missionId]: bestScore }` (server-written; Firestore rules already block
  client writes to non-`displayName` fields).

## Badges (FR-08a)

Nine badges in `server/content/badges.js`, judged on the player's state *after* each
submitted attempt (pure `evaluateBadges`). Awards are stored in `users.badgeIds` and
`users.badgeEarnedAt`, returned as `newBadges` in the submit result, and listed by
`GET /api/badges`. Players who already qualify are backfilled on their next submission.
The profile page now shows server-awarded badges instead of the old hardcoded list.

## Admin user management (FR-10, FR-10b, FR-10c) and sign-in (FR-02b)

| Method | Path | Purpose |
|---|---|---|
| `PATCH` | `/api/admin/users/:uid/status` | `{ active, reason? }` suspend / reactivate |
| `DELETE` | `/api/admin/users/:uid` | Permanently delete login + profile |
| `GET` | `/api/admin/audit` | Recent admin actions |

- Suspending disables the Firebase Auth account and revokes refresh tokens. `verifyToken` now
  calls `verifyIdToken(token, true)`, so a suspended player's next API call returns 403
  `account_suspended`; the client signs them out and the login page shows the SRS message.
  (Direct Firestore reads can continue until the ID token expires, up to 1 hour.)
- Admins cannot suspend/delete themselves or other admins (Firestore role or `admin` claim).
- Every action writes to `adminAuditLogs` (action, admin uid, target, timestamp, reason).
  The collection is closed to clients in `firestore.rules` — **redeploy the rules**:
  `firebase deploy --only firestore:rules`.
- Admin Users tab: search, role/status filters, pagination, confirm dialog, audit-log tab.
- Login lockout: 5 failures -> 15 minutes, tracked per email in `localStorage`
  (`utils/loginLockout.js`). This is a UI-level control; Firebase Auth's own throttling is the
  server-side backstop. A truly server-enforced lockout needs a pre-login endpoint.

## Not done yet

- Mobile still uses the old client-side scene screens and `scoreService`.
- Old scene files in `client/.../game/scenes/` are no longer routed. Delete once the new runner
  has been played end to end. `CorporateMission.jsx` / `HealthcareMission.jsx` were untracked.
- Richer question types (click the red flags, multi-step consequences).
- Leaderboard still lists suspended players; filter once a leaderboard projection exists.
- No automated client tests yet (lockout logic was checked with a throwaway script).
