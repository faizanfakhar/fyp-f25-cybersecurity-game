# Writing a CyberCity scenario

Scenarios live in `server/content/scenarios/<location>.js` (one array per
location) and are validated by `cityScenarioSchema` in
`server/content/scenarioSchema.js` when the server starts. A broken scenario
stops the server and fails `npm test`, so mistakes never reach players. The
reference scenarios are `home.js` (#2, Decision) and `street.js` (#5 Decision,
#8 Investigation, #9 Talk): copy the closest one.

## Content rules (CLAUDE.md rule 4)

- Teach recognition and defence. No working attack steps.
- Fictional names only: people, banks (SecureBank, Crescent Bank, Indus Mutual
  Bank), couriers (SwiftPost, Indus Express, Ravi Couriers), companies (Nexus
  Corp). Pakistani context, amounts in rupees.
- Power Plant: generic "turbine" / "cooling pump" readings, no real PLCs,
  protocols or plant names.

## Fields every scenario has

| Field | Meaning |
|---|---|
| `id` | kebab-case, unique, e.g. `street-usb-drop`. Never rename a live id: players' stars are stored under it. |
| `number` | its row in GAME_PLAN §8 |
| `location` | must match the file name |
| `title`, `story` | card title, one or two lines that set the scene |
| `attackType` | one of `CITY_ATTACK_TYPES`; the Director tracks success per type |
| `difficulty` | 1–3 |
| `required` | default `true`: counts towards completing the location (and unlocking the next) |
| `tutorial` | default `false`: served first to a player who has played nothing in this location (one per location at most; Home's is #2) |
| `hint` | Cyber Sense line: a nudge, never the answer |
| `parTimeSec` | finishing within this earns the speed star |
| `staging` | how it starts (below) |
| `variants` | at least 3: `{ id, vars }` filling the `{{placeholders}}` |
| `defence` | one of the four types (below) |
| `consequences` | `success.xp`, optional `success.meters`; `failure.meters` (negative deltas), `failure.flags`; `upgrades` |
| `flagWeights` | e.g. `{ "weak-password": 3 }`: the Director serves it 3× as often to players with that flag |
| `debrief` | `lesson`, 2–4 `redFlags`, `action` (what to do in real life) |

### Placeholders

Any string may contain `{{name}}`. Every variant must define every name the
scenario uses (the schema checks). Use them for senders, domains, amounts,
names: whatever should change between plays.

### Staging

| `trigger` | Fields | Starts when |
|---|---|---|
| `interact` | `target`: an interactable id, e.g. `street:atm`, `home:laptop` (see `scenes/interiors/layouts.js` and `CityScene.js`) | the player presses E on it |
| `phone` | `app` (`messages`, `calls`, `authenticator`), `delaySec`, `from`, `preview` | after the delay a notification arrives; opening it starts the encounter |
| `enter` | `delaySec` | the delay after entering the location |

Every trigger also takes `show`: up to 4 staging prop names the scene reveals
while this encounter is armed (and hides again afterwards), e.g.
`["atm-skimmer", "atm-loiterer"]`. The scene owns what each name looks like:
`addStaging()` in `CityScene.buildStagingProps()`, or `api.stage()` in
`scenes/interiors/layouts.js`. An interactable tied to a prop (`street:usb`)
only exists while the prop is shown. `interact` staging can also carry
`networks` (`[{ ssid, secure }]`): the phone's Wi-Fi app lists them while the
encounter is armed and tapping one starts it.

## Defence types

**D — Decision.** `prompt`, optional `artefact` (`kind`: sms, email, popup,
note, web, call; `from`, `subject`, `url`, `body`), `select` (`one` or `many`),
2–6 `options` each with `safe` and `feedback`, `minSafe`. Blocked = no unsafe
pick and at least `minSafe` safe picks. Accuracy = safe picks ÷ safe options.

**T — Talk.** `caller { name, role }`, `start`, `nodes`. A node has `speaker`,
`text`, optional `timerSec` + `timeoutChoice` (chosen for the player when time
runs out) and 2–4 `choices`. A choice has a `rating` (`safe`, `risky`,
`unsafe`), `feedback` and exactly one of `next` (another node) or `end`
(`blocked` or `breach`). No loops; at least one choice must end `blocked`.
Accuracy = safe replies ÷ replies.

**I — Investigation.** `target` (interactable id the camera frames), `prompt`,
2–8 `hotspots` (`label`, `offset` [x, y, z] metres from the target's anchor,
`evidence`, `note`, optional `prop: "person"` to stand a bystander there),
optional `minEvidence` (default: half the evidence, rounded up), and a
`decision` with 2–4 options. Blocked = safe decision and enough evidence
flagged. Accuracy = (evidence found − wrong flags) ÷ evidence. Give the target
interactable a `data.anchor` `{ x, y, z, rotY }` at the object's base so
offsets line up.

**M — Mini-game.** `gameId` (a key of `server/content/minigames.js`),
`prompt`, `params` (sent to the game), `passScore` (never sent). The server
rejects impossible results using the game's limits. The loader refuses a
`gameId` with no limits entry. Built so far (scores 0–1000, a win is always
600 or more, so use `passScore: 600`):

| `gameId` | `params` | Scene |
|---|---|---|
| `router-setup` | `brand`, `device`, `ssid` | `minigames/RouterSetupGame.js` |
| `password-forge` | `bank`, `mail` | `minigames/PasswordForgeGame.js` |

## What the player sees, and when

| Moment | Sent to the browser |
|---|---|
| armed (`POST /api/director/next`) | title, type, staging, hint |
| begun (`POST /api/encounters/:id/begin`) | story, defence without `safe`, `evidence`, `rating`, `feedback`, `note`, `next`/`end` or `passScore` |
| talk step | the next node only |
| finished | the result and the debrief, now with the answers (`reveal`) |

`server/test/encounterRules.test.js` checks no payload before the end
carries an answer key.

## Scoring (server)

- **Stars**: breach 0; blocked 1, +1 for full accuracy, +1 for beating `parTimeSec`.
  For a mini-game, a score of 90% of its max or more counts as full accuracy.
- **XP**: `success.xp × stars ÷ 3`, only the improvement over the player's best
  stars for that scenario (replays cannot farm XP). Added to `totalScore`.
- **Meters**: on a breach `failure.meters` apply, scaled by the smallest
  `failureScale` of any owned upgrade listed. Security Health at 0 is a
  knockout: it is restored to 50 and the same scenario is served next.
- **Unlocks**: a location is complete when every `required` scenario in it was
  blocked once. Mail Centre needs Home and the Street; each later location
  needs the one before.

## Checklist

1. Add the object to the scene if the staging or investigation needs a new
   interactable, and any `show` props.
2. Write the scenario; `cd server && npm test`.
3. Play it in `/play` with each variant; read the debrief for typos.
