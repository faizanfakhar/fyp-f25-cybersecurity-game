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
| `after` | default `[]`: scenario ids that must be completed before the Director serves this one (the final event, #28, waits for #25–27). Checked at load time |
| `hint` | Cyber Sense line: a nudge, never the answer |
| `parTimeSec` | finishing within this earns the speed star |
| `staging` | how it starts (below) |
| `variants` | at least 3: `{ id, vars }` filling the `{{placeholders}}` |
| `defence` | one of the five types (below) |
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
| `phone` | `app` (`messages`, `calls`, `authenticator`, `mail`), `delaySec`, `from`, `preview` | after the delay a notification arrives; opening it starts the encounter. In the Authenticator the push has Approve / Deny: Approve answers with the option id `approve` at once, Deny opens the Decision with `deny` ticked, so a push Decision must offer options with those ids (#14) |
| `enter` | `delaySec` | the delay after entering the location |

Every trigger also takes `show`: up to 4 staging prop names the scene reveals
while this encounter is armed (and hides again afterwards), e.g.
`["atm-skimmer", "atm-loiterer"]`. The scene owns what each name looks like:
`addStaging()` in `CityScene.buildStagingProps()`, or `api.stage()` in
`scenes/interiors/layouts.js`. Interiors also have `api.stageCustom(name,
build)` for meshes that animate while shown (alarm lamps, screens turning
red one by one) and `api.stageFollower(name, …)` for a character who
follows the player (#19). One name is one prop: group several objects
under a single `stageCustom` name. An interactable tied to a prop (`street:usb`)
only exists while the prop is shown. `interact` staging can also carry
`networks` (`[{ ssid, secure }]`): the phone's Wi-Fi app lists them while the
encounter is armed and tapping one starts it.

## Defence types

Five types: D, T, I, M and F (the final event, #28 only).

**D — Decision.** `prompt`, optional `artefact` (`kind`: sms, email, popup,
note, web, call, wifi, push; `from`, `subject`, `url`, `body`), `select` (`one` or `many`),
2–6 `options` each with `safe` and `feedback`, `minSafe`. Blocked = no unsafe
pick and at least `minSafe` safe picks. Accuracy = safe picks ÷ safe options.

- Optional `screen` `{ kind: email | webpage | siem | access, view }` renders the shared
  viewers (`src/game/viewers`) in the panel; with an `interact` trigger the
  camera frames the target meanwhile. Vars are strings, so a web page's
  `fields` is `"A|B|C"` and `ssl` is `"true"`/`"false"` (the client converts).
- Optional `recovery` `{ gameId, prompt, params, passScore, failureScale }`:
  an unsafe answer continues as that mini-game instead of ending (#11). It is
  always a breach (0 stars); winning it makes the outcome `contained`,
  multiplies the failure meters by `failureScale` and adds no flags.

**T — Talk.** `caller { name, role, voiceNote?, video? }` (`voiceNote: true` shows a
waveform with Play and the lines as a transcript, #12; `video: true` shows a
stylised video call whose glitches are the red flags: late lip-sync, no
blinking, smeared edges, #20), `start`, `nodes`. A node has `speaker`,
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
| `red-flag-hunt` | `timeSec`; plus `hunt` (below) | `minigames/RedFlagHuntGame.js` |
| `ransomware-recovery` | `file` (shown in the intro) | `minigames/RansomwareRecoveryGame.js` |
| `log-detective` | plus `hunt` with `kind: "logs"` (below) | `minigames/LogDetectiveGame.js` |
| `packet-firewall` | `service`, `attacker` (an IP prefix such as `"185.220."`), `port` | `minigames/PacketFirewallGame.js` |
| `network-isolator` | `start`: reception, lab or admin | `minigames/NetworkIsolatorGame.js` |
| `patch-rush` | plus `match` (below) | `minigames/PatchRushGame.js` |
| `segment-the-plant` | `start`: office, files or mail (where the attacker begins) | `minigames/SegmentThePlantGame.js` |

Every mini-game shows a how-to card (up to 15 s) the first time, offers
Easy / Normal / Hard, and plays with mouse, touch or keyboard. `params.level`
(1–3) makes the picker offer only that level (#25 is always Hard). On New
Game+ the server sends `level: 3` for every mini-game and recovery stage. Its rules
live in a plain module next to the scene (`logDetective.js`, …) with tests.
An M defence may also carry a `screen` (shown above the Start button, #18).

**Red-Flag Hunt** needs `hunt: { kind, header, segments }`: 4–16 segments
`{ id, text, flag, why }` (every flag needs a `why`; at least 2 flags, not all).
The browser gets only `id` and `text`. The client sends the marked `picks`
and the **server** scores them: (hits − ½ × false alarms) ÷ flags × 1000; the
client's own score is ignored. Use `passScore: 700`.

**Log Detective** uses the same `hunt`, with `kind: "logs"`: each segment's
text is one log line, `time|level|source|user|event` (five parts, checked for
every variant). The table is sorted by time on screen, so authored order
does not give anything away. Add at least one line that looks scary but is
a control working (a blocked login, a blocked scan) as a trap.

**Patch Rush** needs `match: { flaws, fixes }`: 3–8 flaws
`{ id, device, text, fix, why }` and 3–10 fixes `{ id, text }`, at least as
many fixes as flaws, every `flaw.fix` naming a fix. The browser gets flaws
without `fix`/`why` and the fixes sorted by id, so **give fix ids neutral
names** (`unplug-pumps`, not `decoy-unplug`). The client sends `pairs`
`[{ flaw, fix }]`; the server scores (right − ½ × wrong) ÷ flaws × 1000.
Use `passScore: 700`.

## What the player sees, and when

| Moment | Sent to the browser |
|---|---|
| armed (`POST /api/director/next`) | title, type, staging, hint |
| begun (`POST /api/encounters/:id/begin`) | story, defence without `safe`, `evidence`, `rating`, `feedback`, `note`, `next`/`end`, `passScore`, hunt `flag`/`why` or the recovery stage |
| unsafe answer with `recovery` | the recovery game's `gameId`, `prompt`, `params` (no `passScore`) |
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
  `failureScale` of any owned upgrade listed (and by `recovery.failureScale`
  when contained). Upgrades are bought in the shop (`content/upgrades.js`:
  price, `clearsFlags`); what one does to a scenario is written on the
  scenario in `consequences.upgrades`, with a `note` the debrief shows.
- **Director**: unplayed scenarios first, then ones not yet blocked, never the
  one just finished; `flagWeights` multiplies a scenario's weight for each
  flag the player carries (e.g. `weak-password: 3` on #14). Security Health at 0 is a
  knockout: it is restored to 50 and the same scenario is served next.
- **Unlocks**: a location is complete when every `required` scenario in it was
  blocked once. Mail Centre needs Home and the Street; each later location
  needs the one before.

**Segment the Plant** (#26): the player taps links to put firewalls on them
and taps shared servers (historian, vendor access) to move them into the DMZ,
then runs the attack. A win stops the attacker before any control system
*and* keeps every business flow working (`segmentPlant.js`, tested; a
brute-force test checks every Easy/Normal win uses the DMZ). Use `passScore: 600`.

**F — Final event.** One encounter, several alerts at once, one clock
(only #28 uses it). `prompt`, `alert` (the banner line), `timerSec`
(60–900) and 2–4 `steps`, each `{ id, scenario, variant, location, label,
priority, why }`. `scenario` and `variant` name an existing D, T or M
scenario and variant (placeholders allowed: the final's own variants pick
them); `priority` runs 1..n with no gaps. The browser first gets the steps
sorted by id with only `id`, `location` and `label`, and sends `{ order }`.
After that each step is played as its own defence with `stepId` in the body,
judged by that scenario's normal rules. Blocked = every step blocked before
the clock runs out. The order is scored pairwise against `priority`, and
`why` is shown only in the debrief. When the clock ends the client sends
`{ timeout: true }`, which the server accepts only within 3 s of the end.
Blocking #28 finishes the story (`gameComplete`, results, New Game+).

## Checklist

1. Add the object to the scene if the staging or investigation needs a new
   interactable, and any `show` props.
2. Write the scenario; `cd server && npm test`.
3. Play it in `/play` with each variant; read the debrief for typos.
