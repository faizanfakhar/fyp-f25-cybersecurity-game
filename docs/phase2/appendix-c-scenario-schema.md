# Appendix C: Scenario schema

Every CyberCity scenario is a plain JavaScript object in
`server/content/scenarios/<location>.js`, validated at server start-up by the Zod
schema `cityScenarioSchema` in `server/content/scenarioSchema.js`. A scenario
that fails validation stops the server, so broken content never reaches players.
The authoring guide is `docs/SCENARIO_AUTHORING.md`.

## C.1 Top-level fields

| Field | Type / limits | Meaning |
|---|---|---|
| `id` | kebab-case slug ≤ 60 | unique, stable (stars are stored under it) |
| `number` | int 1–99 | row in the game plan's scenario table |
| `location` | `home` · `street` · `mail` · `bank` · `office` · `hospital` · `plant` | where it is staged |
| `title` | ≤ 120 chars | card title |
| `attackType` | one of 20 types: phishing, smishing, vishing, malware, wifi, physical, skimming, qr, ransomware, mfa-fatigue, social-engineering, bec, deepfake, insider, iot, ics, brute-force, password, privacy, coordinated | the Director tracks success per type |
| `difficulty` | int 1–3 | |
| `required` | bool, default true | counts towards completing the location |
| `tutorial` | bool, default false | served first to a new player in that location |
| `after` | ≤ 6 scenario ids | prerequisites (the final waits for #25–#27) |
| `story` | ≤ 800 chars | scene-setting text |
| `hint` | ≤ 160 chars | "Cyber Sense" nudge, never the answer |
| `parTimeSec` | int 10–600 | beating it earns the speed star |
| `staging` | see C.2 | how the attack starts |
| `variants` | ≥ 3 × `{ id, vars }`, each value ≤ 200 chars | fill the `{{placeholders}}`; every variant must fill every placeholder used |
| `defence` | one of five types, C.3 | what the player does |
| `consequences` | C.4 | XP, meter changes, flags, upgrade effects |
| `flagWeights` | `{ flag: 0–10 }` | Director weight multiplier for players carrying the flag |
| `debrief` | `lesson` ≤ 400, 2–4 `redFlags`, `action` ≤ 300 | shown after every outcome |

## C.2 Staging (discriminated on `trigger`)

| `trigger` | Fields |
|---|---|
| `interact` | `target` (an interactable id such as `street:atm`), `show` (≤ 4 staging props), optional Wi-Fi `networks` |
| `phone` | `app` (`messages` · `calls` · `authenticator` · `mail`), `delaySec` 0–300, `from`, `preview`, `show` |
| `enter` | `delaySec` 0–300, `show` |

## C.3 Defence types (discriminated on `type`)

| Type | Name | Content | Judged by |
|---|---|---|---|
| `D` | Decision | an artefact (sms, email, popup, note, web, call, wifi, push), `select` one/many, options `{ id, text, safe, feedback }`, `minSafe` | all picks safe and at least `minSafe` |
| `T` | Talk | a dialogue tree: nodes with caller lines and choices that lead to another node or an outcome | the path the player takes, stepped on the server |
| `I` | Investigation | 3D hotspots on objects, some of them evidence | finding the evidence without false accusations |
| `M` | Mini-game | `gameId`, `params`, `passScore`; Red-Flag Hunt / Log Detective carry `hunt` segments (≥ 2 flags, each with a `why`, plus harmless ones), Patch Rush carries `match` content | server re-scoring for those three, plausibility limits for the rest |
| `F` | Final | `prompt`, `alert`, `timerSec` 60–900, 2–4 `steps` naming other D/T/M scenarios with a `priority` | every step blocked before the clock ends; order scored pairwise |

Schema checks across fields include: unique ids, at least one safe **and** one
unsafe option, single-choice decisions with `minSafe` 1, hunt content for
hunt-scored games, final steps pointing at existing scenarios and variants, and
`after` ids that exist.

## C.4 Consequences

```js
consequences: {
  success: { xp: 0–1000, meters: { security, money, privacy } },
  failure: { meters: { security: -100–100, money: Rs, privacy }, flags: [≤ 4 slugs] },
  upgrades: { "password-manager" | "vpn" | "security-key" | "antivirus":
              { failureScale: 0–1, note } },
}
```

## C.5 What the browser receives

`publicStaging()` and `publicDefence()` strip every `safe` flag, option
`feedback`, evidence marker, hunt `flag`/`why`, `passScore` and final-step
`priority`/`why` before an encounter is sent. They come back only in the
response to the player's answer (rule 2: answers never reach the browser early).

## C.6 Example: scenario #2 (`server/content/scenarios/home.js`)

```js
{
  id: "home-parcel-smish",
  number: 2,
  location: "home",
  title: "The parcel that never was",
  attackType: "smishing",
  difficulty: 1,
  tutorial: true,
  story: "Your phone buzzes. A courier says a parcel for you is on hold.",
  hint: "Unexpected delivery fee? Look closely at the link before you tap anything.",
  parTimeSec: 45,
  staging: {
    trigger: "phone",
    app: "messages",
    delaySec: 12,
    from: "{{sender}}",
    preview: "Your parcel is on hold. Pay the Rs {{fee}} redelivery fee...",
  },
  variants: [
    { id: "swiftpost", vars: { sender: "SwiftPost PK", fee: "149", domain: "swiftpost-redeliver.top", courier: "SwiftPost" } },
    { id: "indus-express", vars: { sender: "+92 341 7782190", fee: "99", domain: "indus-xpress-pk.info", courier: "Indus Express" } },
    { id: "ravi-couriers", vars: { sender: "RaviCouriers", fee: "250", domain: "ravi-couriers.help-desk.cc", courier: "Ravi Couriers" } },
  ],
  defence: {
    type: "D",
    prompt: "What do you do with this message? Pick every action you would take.",
    artefact: {
      kind: "sms",
      from: "{{sender}}",
      body: "{{courier}}: Your parcel is on hold due to an unpaid redelivery fee of Rs {{fee}}. Pay within 12 hours or it will be returned: https://{{domain}}/pay",
    },
    select: "many",
    minSafe: 1,
    options: [
      { id: "inspect", text: "Check where the link really goes, without tapping it", safe: true, feedback: "Right: the domain is a look-alike, not the courier's official site." },
      { id: "report", text: "Report it as spam and block the sender", safe: true, feedback: "Reporting helps the network block the sender for everyone." },
      { id: "delete", text: "Delete the message", safe: true, feedback: "Good: nothing to keep once it is reported." },
      { id: "pay", text: "Tap the link and pay, it is only a small fee", safe: false, feedback: "The small fee is bait: the form steals your card details." },
      { id: "reply", text: "Reply STOP to unsubscribe", safe: false, feedback: "Replying confirms your number is active and invites more scams." },
    ],
  },
  consequences: {
    success: { xp: 60 },
    failure: { meters: { security: -15, money: -12000, privacy: -15 }, flags: ["leaked-card"] },
  },
  debrief: {
    lesson: "Couriers do not ask for small fees through links in SMS. Smishing uses urgency and tiny amounts so you pay without thinking.",
    redFlags: [
      "A delivery you were not expecting",
      "A deadline: pay within hours or lose the parcel",
      "A link to a look-alike domain, not the courier's site",
    ],
    action: "Never pay from an SMS link. Check deliveries in the courier's official app or website, then report the message as spam.",
  },
},
```
