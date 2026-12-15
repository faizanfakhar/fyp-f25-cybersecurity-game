# Sprint 7 — Mail Centre and SecureBank (Phase 5)

The Mail Centre and SecureBank are playable: scenarios 10–16 with three
variants each, two new mini-games, the Authenticator and Mail phone apps, a
voice note, and an upgrades shop at the bank. The old Phishing and Banking
missions are retired; their emails and cloned portals live on as variants.

## What changed

### Content (`server/content/scenarios/mail.js`, `bank.js`, `upgrades.js`)

| # | Where | Attack | Defence | Variants |
|---|---|---|---|---|
| 10 | Mail terminal | Phishing inbox | M Red-Flag Hunt (timed) | Sutlej Bank suspension and job-offer fee (the phishing mission's items 1 and 3), parcel returned |
| 11 | Mail kiosk | "Invoice.pdf.exe" from a known supplier | D on an email screen; opening it → M Ransomware Recovery | Hamid Traders, Zainab Printing, Indus Office |
| 12 | Phone, Messages | Voice-clone voice note from family | T (shared secret, call back), waveform and transcript | cousin, Ammi, uncle |
| 13 | Bank guest PC | Look-alike banking portal | D on a web page screen | Ravi, Margalla, Kohsar (the banking mission's items 1, 3, 5) |
| 14 | Phone, Authenticator | MFA fatigue | D: Approve / Deny on the push, then change password and report | SecureBank app, PakMail, ChatterBox |
| 15 | Bank teller | "New staff" asks for full card details | T (refuse, ask the manager) | Faraz, Hina, Usman |
| 16 | Phone, Mail | Landlord's "new bank account" | D on an email screen (verify on a known number) | Mr. Malik, Mrs. Shah, Qureshi Estates |

Upgrades (Bank Balance, bought on the server):

| Upgrade | Price | Changes |
|---|---|---|
| Password manager | Rs 3,000 | #4 damage ×0.3, #13 ×0.4; clears `weak-password` |
| VPN | Rs 2,500 | #7 ×0.3; clears `open-wifi` |
| Hardware security key | Rs 6,000 | #13 ×0.1, **#14 ×0 (MFA fatigue is harmless)** |
| Antivirus | Rs 4,000 | #3, #5, #11 ×0.5; clears `malware-infected` |

Every debrief where an upgrade helped says why (`upgradeNotes`).

Cross-scenario flags: the server sets them on a breach (`weak-password` from
#4, `leaked-email` from #7 and #10, `leaked-credentials` from #13,
`malware-infected` from #11, …) and the Director reads them through
`flagWeights`: a weak password makes #14 three times as likely; a leaked
email makes #13 and #16 twice as likely.

### Server

- `scenarioSchema.js`: Decision `screen` (email / webpage view) and
  `recovery` stage; Talk `caller.voiceNote`; Mini-game `hunt` (segments with
  `flag` + `why`, checked: ≥2 flags, not all, unique ids); `push` artefacts;
  the `mail` phone app.
- `encounterRules.js`: `publicDefence` sends the screen and the hunt's
  segment text only; `scoreHunt` (hits − ½ per false alarm); the client's
  Red-Flag Hunt score is ignored and `picks` are required; `evaluateRecovery`;
  `meterDelta` takes an extra scale; `-0` deltas are cleaned up.
- `worldService.js`: an unsafe Decision with `recovery` replies
  `{ done: false, recovery }` and stores the stage; `begin` resumes it after a
  reload; answering again is refused; the recovery result finishes the
  encounter as `contained` (failure meters × `failureScale`, no flags,
  0 stars) or `breach`.
- `director.js`: after unplayed scenarios, ones not yet blocked come before
  completed ones, so a breach is replayed sooner (found while testing: the
  Director kept serving completed Home scenarios instead of the one #3 the
  player still needed to unlock the Mail Centre).
- `shopService.js` + routes: `GET /api/shop`, `POST /api/shop/buy`. One
  transaction checks the item, that SecureBank is unlocked, ownership and the
  balance; it spends, adds the upgrade and clears its flags.
- Missions: `phishing` and `banking` are `retired` (out of the catalogue and
  the dashboard; Corporate now opens first). `GET /api/attempts/history`
  lists finished attempts, retired missions included, for the profile.
- `minigames.js`: limits for `red-flag-hunt` and `ransomware-recovery`
  (6–150 s, ≤300 events).

### Client

- `DecisionPanel` renders `screen` with `EmailViewer` / `WebPageViewer`
  (`screenView()` converts `fields` and `ssl`); the camera frames the
  terminal or PC (`SCREEN_FOCUS` → `WorldScene.focusScreen`, the player is
  hidden meanwhile) and returns after.
- Staging props: `terminal-mail`, `kiosk-mail` (new `mail:kiosk`
  interactable), `pc-portal`.
- `RedFlagHuntGame` (`redFlagHunt.js`): tap lines to mark them, Report or
  time out; a neutral "Report sent" card because only the server knows the
  score; the debrief lists every line with ✅ / missed / false alarm and why.
- `RansomwareRecoveryGame` (`ransomwareRecovery.js`): contain → find patient
  zero (earliest `.locked` time) → restore the newest offline backup from
  before the infection, under one timer; 300 per step − 100 per wrong pick +
  time bonus. No pass threshold in the client.
- `ScenarioRunner`: recovery stage (switches the active defence to the
  mini-game, also on resume), Authenticator answers (`preset` / `submit`),
  toasts per app, the shop kiosk.
- Phone: **Mail** app; **Authenticator** with a climbing request count and
  Approve / Deny.
- `DialogueOverlay`: voice note with waveform, Play (speechSynthesis, low
  pitch) and transcript.
- `ShopOverlay`: catalogue, balance, what each upgrade changes, Buy.
- Debrief: "Breach contained" (amber), hunt reveal, recovery score.
- Profile: **Mission history** (retired missions tagged).

## Tests

- Server (92): content validation of 10–16; hunt scoring and that the begin
  payload has no `flag`/`why`; a claimed score of 1000 is overridden;
  recovery flow (no `passScore` sent, resume, re-answer refused, contained
  −12 = −30 × 0.4, failed recovery = full breach + flag); Mail → SecureBank
  unlock; upgrade effects (security key → 0 damage on #14, smallest scale
  wins); weak-password makes #14 more likely; Director prefers unfinished
  scenarios; shop purchase validation (unknown, locked, owned, too poor),
  flag clearing, server-side write and a second buy refused; attempt history
  keeps retired missions.
- Client (120): Red-Flag Hunt rules (no answer key in the round),
  Ransomware Recovery rules (patient zero, backups, scoring), screen
  conversion, recovery switch and resume, Authenticator Approve/Deny,
  shop kiosk, toasts.

## How to run

```bash
cd server && npm run dev                                   # http://localhost:5001
cd client/fyp-f25-cybersecurity-game && npm run dev        # http://localhost:5173/play
```

## Playthrough checklist

Account with Home and the Street blocked, desktop Chrome:

- [x] Mail Centre door opens after the last Home/Street block ("Unlocked" toast).
- [x] #10: "✉ 1 new message" over the terminal; E → Start → level; tap lines (🚩), Report → "Report sent"; debrief shows hits, false alarms and why for each line (6 hits + 1 false alarm = 917, blocked ★★★).
- [x] #11: "📎 Invoice" label over the kiosk; E → the email in the email viewer, camera framed on the kiosk; ticking "Open the attachment" → Ransomware Recovery; a wrong pick shows why; contain → "Breach contained", 0 stars, Security −12, Balance −Rs 2,400.
- [x] #11 again (served next because it is not yet blocked): call + report → blocked.
- [x] #12: voice note in Messages; waveform, Play speaks it, transcript types out; secret question → the dodge with a countdown → call back → blocked.
- [x] SecureBank unlocks after the Mail Centre's three are blocked.
- [x] Shop at the upgrades kiosk: four upgrades with prices and effects; buying the security key drops the balance in the shop and the HUD; "✓ Installed".
- [x] #15: teller → refuse → manager → report → blocked.
- [x] #16: email arrives in the phone's Mail app (toast "✉️ New email…"); Open email → email viewer → blocked.
- [x] #13: "🌐 Internet banking login" over the guest PC; E → cloned portal in the web page viewer ("Not Secure", look-alike URL), camera framed on the PC → blocked.
- [x] #14: Authenticator shows the push with a climbing count and Approve / Deny.
- [x] #14: tap Deny on the push → panel opens with Deny ticked → add change password + report → blocked ★★★, no meter loss.
- [ ] #14: Approve with the security key → breach with **no** meter loss and the key's note (covered by server tests; not yet tapped in the browser).
- [x] Without a security key, tapping Approve on the push → straight to the breach debrief: Balance −Rs 20,000, Privacy −20, Security −15, HUD updated.
- [x] Dashboard: no Phishing or Banking missions (the dashboard had its own hard-coded list; fixed). Missions page lists only Corporate and Healthcare.
- [ ] Profile → Mission history still lists old phishing/banking attempts (tagged "retired"): to recheck on an account that has old attempts.
- [ ] Phone-sized window: both new mini-games fit and are tappable.

Checked in Chrome against the real API and Firestore: every ticked line.
The browser session signed out overnight before the #14 tap; #14's
Approve/Deny paths, the zero-damage key and the history endpoint are covered
by tests.

## API changes

- `POST /api/encounters/:id/respond` may answer `{ done: false, recovery: { gameId, prompt, params } }`.
- `POST /api/encounters/:id/begin` may include `defence.screen`, `defence.hunt` (segments `{ id, text }`) and, when resuming, `defence.recovery`.
- `POST /api/encounters/:id/minigame` accepts `picks` (required for Red-Flag Hunt).
- Results may have `outcome: "contained"`; `debrief.reveal.hunt` and `debrief.reveal.recovery`.
- New: `GET /api/shop`, `POST /api/shop/buy { upgradeId }`, `GET /api/attempts/history`.
- `GET /api/missions` no longer lists `phishing` or `banking`.

## Known issues

- Authenticator answers rely on the option ids `approve` / `deny` in the
  scenario (documented in SCENARIO_AUTHORING).
- The staging label over the bank PC is very large while the camera frames
  the screen; hiding staging labels during a screen focus would look cleaner.
- Talk overlays always show a phone icon for the caller, also for the teller
  standing in front of you (#15).
- speechSynthesis voices differ per browser; with none, Play is disabled and
  the transcript still works.
- `bank_guardian` (pass both legacy banking missions) can no longer be
  earned by new players; it stays for those who have it.
- Test data: the developer account used for the playthrough now has Home,
  Street and Mail Centre complete, #13, #15 and #16 blocked, and a security key.
