# Sprint 6 — Home and the Street (Phase 4)

Home and the Street are fully playable: scenarios 1–9 with at least three
variants each, two mini-games, a new-player intro and an in-world tutorial.
The old tutorial mission is retired from the dashboard.

## What changed

### Content (`server/content/scenarios/home.js`, `street.js`)

| # | Location | Attack | Defence | Starts |
|---|---|---|---|---|
| 1 | Home | Neighbour on the Wi-Fi (default router settings) | M Router Setup | E on the router (⚠ alert shown) |
| 2 | Home | Parcel smishing SMS | D (multi-select) | SMS 12 s after entering; **tutorial scenario** |
| 3 | Home | Fake update pop-up | D | E on the laptop (red pop-up shown) |
| 4 | Home | Weak passwords for new bank + mail accounts | M Password Forge | E on the laptop (sign-up shown) |
| 5 | Street | USB stick "Salaries 2026" on the pavement | D | E on the stick (only there while armed) |
| 6 | Street | QR sticker over the parking meter's code | I | E on the meter (sticker + scanning phone shown) |
| 7 | Street | Café Wi-Fi evil twin | D (Wi-Fi artefact) | E on the café's Wi-Fi sign, or the phone's Wi-Fi app |
| 8 | Street | ATM skimmer + shoulder surfer | I | E on the ATM (skimmer, keypad overlay, camera strip, loiterer) |
| 9 | Street | "Bank fraud team" call asking for the OTP | T | call 25 s after arriving |

Every debrief has 2–4 red flags and a real-life action; a test rejects real
brand names. Fictional names only (SecureBank, Crescent Bank, PakMail,
SwiftPost PK, NetBridge, Daily Grind…), amounts in rupees.

### Server

- Schema: `staging.show` (props to reveal), `staging.networks` (phone Wi-Fi
  list), `tutorial` flag, `wifi` artefact kind. Loader refuses an M scenario
  whose `gameId` has no limits.
- Director: a tutorial scenario comes first for a player who has played
  nothing in that location (so Home always opens with the SMS).
- Mini-game limits for `router-setup` / `password-forge` (6–150 s, ≤ 300
  events). A mini-game score ≥ 90% counts as full accuracy for the star.
- Unlocks: Home and the Street are open from the start; the Mail Centre opens
  when every scenario in both has been blocked once (test covers "not before").
- Legacy missions: `tutorial` is `retired` (not in `MISSION_LIST`), Phishing
  has no prerequisite, Fresh Recruit is earned by any first pass. Old attempts
  and badges still resolve.

### Client

- **Staging** (`WorldScene.addStaging/refreshStaging`, `CityScene.buildStagingProps`,
  `api.stage()` in interior layouts): props appear while their encounter is
  armed and disappear after; tied interactables (the USB stick) only exist
  while shown.
- **Phone**: new Wi-Fi app listing the staged networks; tapping one starts #7.
- **Investigation framing** scales with the object (`framing()`): the parking
  meter is framed closer than the ATM.
- **Mini-games** (`src/game/minigames/`): `MiniGameScene` base (fits a 760×560
  layout to any screen; level picker Easy / Normal / Hard; timer bar; win /
  lose card; Continue sends `{ gameId, score, durationMs, events }`).
  - `RouterSetupGame`: admin page with 4 / 6 / 8 settings in 120 / 90 / 60 s;
    Hard adds a decoy that is already safe. Rows only colour safe / risky
    after the player changes them. Rules: `routerSetup.js`.
  - `PasswordForgeGame`: 2 / 2 / 3 accounts, needing 1 / 100 / 10,000 years
    to crack, in 120 / 90 / 60 s. Live crack-time meter; rejects common,
    profile-based (name, pet, birth year, city shown on screen), reused and
    weak passwords. Rules: `passwordForge.js` (documented estimate, no
    zxcvbn: `length × log2(pool)` with penalties, at 10¹⁰ guesses/s).
    **Privacy**: the password exists only in a DOM `<input>` and an in-memory
    reuse list, both removed when the round ends; the result carries only
    event types (`forge`, `reject-weak`, …). Checked in the browser: the
    request body has no password text.
- **Intro** (`systems/tutorial.js`, `ui/Tutorial.jsx`): a new player's
  "Start" plays a letterboxed camera pan (street, café, ATM, front door) with
  four captions; "Skip intro", then "Start playing" (the click takes the
  pointer lock).
- **Tutorial**: five coach cards (move → go home → press E → open the phone →
  first attack), advanced by game events. Esc → "Skip tutorial". Finished or
  skipped is remembered in `localStorage`; any stars on the account also
  count as returning. New session status `cutscene` freezes input.

## Tests

- Server: 80 (`node --test`): content (numbers 1–9, all four defence types,
  one tutorial scenario, red flags, no real brands, unknown mini-game),
  Director tutorial rule, mini-game flow and the 90% star, unlock chain
  (Mail only after all nine), retired mission.
- Client: 102 (Vitest): Router Setup and Password Forge scoring and the
  crack-time estimate, tutorial steps and store.
- Lint: only the 3 known `legacy-stage` warnings. Build passes.

## How to run

```bash
cd server && npm run dev                                   # http://localhost:5001
cd client/fyp-f25-cybersecurity-game && npm run dev        # http://localhost:5173/play
```

To see the intro again on a device: `localStorage.removeItem("cybercity.tutorial.v1")`
on a fresh account (accounts with stars count as returning).

## Playthrough checklist

New account, desktop Chrome:

- [ ] Ready panel says **Start**; the intro pans the street with 4 captions; Skip works; **Start playing** locks the mouse.
- [ ] Tutorial 1/5 → walk 4 m → 2/5 → enter Home → 3/5 → E on the laptop → 4/5 → P → 5/5.
- [ ] The parcel SMS arrives ~12 s after entering Home; Messages → Open message; answer; debrief; "Tutorial complete" toast.
- [ ] Reload: no intro, no tutorial.
- [ ] #1 router: ⚠ alert over the router; E → Start → each level; wrong pick shows ✗ and why; Save early warns; win → debrief; let the timer run out once → breach.
- [ ] #3 laptop shows the red pop-up; answer wrongly once → Security −25, Privacy −10.
- [ ] #4 laptop shows "Create account"; try a profile password (Ayesha…), a reused one, a weak one; forge two passphrases; debrief.
- [ ] Street #5: blue stick with a glint outside the café; E → Pick up; it disappears after the debrief.
- [ ] #6: sticker and phone on the meter; investigation framed close; flag sticker + preview; pay officially.
- [ ] #7: phone → Wi-Fi lists three networks; tap one → Decision with the Wi-Fi artefact.
- [ ] #8: skimmer, keypad overlay, camera strip and a man at your shoulder; flag them in 3D.
- [ ] #9: call after 25 s; Calls → Answer; hang up.
- [ ] After all nine are blocked: "Mail Centre unlocked" toast; the door opens.
- [ ] Missions page: no Cyber Basics Briefing; Phishing is first and open.
- [ ] Phone-sized window (~390×844): both mini-games fit and buttons are tappable.

Checked in Chrome during this sprint (real API + Firestore): all of the above
except a fresh account (the intro and tutorial were forced on a returning
account), the timer running out, and the phone-sized window.

## API changes

No new endpoints. `POST /api/director/next` may now include
`staging.show` and `staging.networks`. `GET /api/missions` no longer lists
`tutorial`.

## Known issues

- **Felt slow or confusing while testing**
  - Every encounter waits ~2–4 s on "Something is happening…" (two
    Firestore transactions); a skeleton card would feel faster.
  - The Router Setup page reveals the right answer as soon as a row is
    changed (green / amber): it teaches, but a determined player can click
    through. Hard's decoy and the mistake penalty limit this.
  - Home's laptop hosts both #3 and #4: the player cannot tell which one is
    armed until the sign-up / pop-up appears.
  - The ATM loiterer stands still; a short "lean in" animation would sell
    shoulder surfing better.
- The café's parasols still have no camera collider.
- FPS fell to ~25 during one test while iCloud Drive was syncing the project
  folder (≈180% CPU); draw calls were unchanged (37) and it recovered to ~46.
  Measure performance with the repo outside iCloud.
- `@react-three/*` and `legacy-stage/` stay: `MissionRunner` (legacy
  missions) still uses them. Phase 6 retires both.
- The intro and tutorial remember "seen" per device, not per account.
- The Firestore rules change from Phase 3 is still not deployed.
