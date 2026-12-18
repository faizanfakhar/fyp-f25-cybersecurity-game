# 2.3 Functional requirements — changes for Phase 2

Same format as the Phase 1 SRS (FR-ID · Module · Description · Priority ·
Source). FR-01 to FR-03, FR-06 and FR-08 to FR-14 are unchanged except where a
note says otherwise. **TODO (supervisor): confirm priorities and sources.**

Notes on unchanged requirements, as built:

- **FR-01b** (verification e-mail) and **FR-02c** (password reset) — check the
  current state before submission; registration requires 6+ characters (Firebase
  default), not the 8-character rule in FR-01. **TODO: either implement or
  reword FR-01.**
- **FR-06** (story mode) is now the location progression of FR-04: completing a
  location's required scenarios unlocks the next; the final attack ends the story
  and opens New Game+.
- **FR-08** scoring is server-authoritative (stars, XP, meters); the leaderboard
  is served by `GET /api/leaderboard` with public fields only.
- **FR-09** chatbot is **Cyber Buddy** on the in-game phone (FR-05c).
- **FR-12** analytics dashboard now covers CyberCity data (success by scenario and
  attack type, time to detect, location funnel, most-missed red flags, mini-game
  score distribution, upgrades bought), filtered by date range and user group.

---

## FR-04 — Virtual Environment Simulation (rewritten)

Table 7: Functional Requirement FR-04: Virtual Environment Simulation

| FR-ID | Module | Description | Priority | Source |
|---|---|---|---|---|
| FR-04 | Virtual Environment | The system shall render a 3D open-world city in the browser using Phaser 3 with Enable3D (three.js), containing a street and seven enterable locations: Home, the Street, Mail Centre, SecureBank, Nexus Corp, City Hospital and the Power Plant. | High | Team / Supervisor |
| FR-04a | Virtual Environment | Each location shall stage its attacks inside the world: objects the player can inspect or use (router, laptop, ATM, parking meter, SIEM console, HMI screens), messages and calls on an in-game phone, and characters who approach the player. | High | Team |
| FR-04b | Virtual Environment | Interiors shall load when the player enters them, behind a fade with a loading tip, and only the models a scene needs shall be loaded. | Medium | Performance budget |
| FR-04c | Virtual Environment | Every attack shall end with a debrief showing the outcome (blocked, contained or breach) in words and icons, stars, XP, meter changes, the red flags and the real-life action. | High | Team |
| FR-04d | Virtual Environment | Locations shall unlock in order: Mail Centre after Home and the Street; each later location after the one before; completion requires blocking every required scenario of a location once. | High | Game design |

## FR-05 — AI-Generated Attack Scenarios (rewritten)

Table 8: Functional Requirement FR-05: AI-Generated Attack Scenarios

| FR-ID | Module | Description | Priority | Source |
|---|---|---|---|---|
| FR-05 | AI Scenarios | The system shall let an administrator generate new **variants** of an authored scenario with a large language model (Groq or OpenAI, chosen by configuration). A variant changes only the scenario's text slots (senders, names, amounts, links); the story, defence and correct answers stay authored. | High | Team / Supervisor |
| FR-05a | AI Scenarios | Generated variants shall be validated against the scenario schema and a safety filter (no real brands or people, no operational attack content, no real-format CNIC, card or phone numbers) and stored as **drafts**. Invalid output shall be retried once with the reasons, then dropped. | High | Security |
| FR-05b | AI Scenarios | An administrator shall review each draft side by side with the authored variant, and may edit, approve or reject it. Only approved variants shall be served to players, and every action shall be written to an audit log. | High | Team |
| FR-05c | AI Scenarios | No AI call shall run during an attack. The Attack Director shall choose from authored and approved variants only. Live AI is limited to the Cyber Buddy assistant and a one-line debrief tip, both cached, rate-limited and with stored fallbacks, and Cyber Buddy shall not reveal which choice is correct while an attack is open. | High | Safety / Team |

## FR-07 — Industrial Modules (rewritten)

Table 10: Functional Requirement FR-07: Industrial Cybersecurity Modules

| FR-ID | Module | Description | Priority | Source |
|---|---|---|---|---|
| FR-07 | Industrial Modules | The system shall provide workplace and industrial locations with sector-specific scenarios: banking (SecureBank), corporate enterprise (Nexus Corp), healthcare (City Hospital) and industrial control systems (Power Plant). | High | Team / Supervisor |
| FR-07a | Industrial Modules | The Power Plant shall simulate an industrial control environment (HMI screens, gauges, alarms) with scenarios on IT/OT segmentation, compromised vendor access and unsafe remote changes, including a network-segmentation mini-game. | High | Supervisor (industrial simulation) |
| FR-07b | Industrial Modules | The story shall end with a **coordinated city-wide attack** in which the player triages simultaneous alerts across locations against one clock; blocking it completes the game. | Medium | Game design |
| FR-07c | Industrial Modules | Each location shall be visually distinct (layout, props, lighting, music) and reached by walking through the city rather than chosen from a menu. | Medium | Team |

---

## FR-15 — Movement and Camera (new)

Table 18: Functional Requirement FR-15: Movement and Camera

| FR-ID | Module | Description | Priority | Source |
|---|---|---|---|---|
| FR-15 | Movement and Camera | The system shall let the player move a third-person character with physics (walk, run, jump) and look around with a mouse-controlled camera that avoids walls. | High | Team |
| FR-15a | Movement and Camera | On touch devices the system shall show a virtual joystick, a look-drag area, a context action button, jump, pause and phone buttons, and shall not require pointer lock. | High | Mobile |
| FR-15b | Movement and Camera | The player shall be able to remap every keyboard action; arrow keys shall always move and Esc shall always pause. Mouse sensitivity and vertical inversion shall be adjustable. | Medium | Accessibility |
| FR-15c | Movement and Camera | Pressing the interact key near an object or character shall show a prompt and start inspection, dialogue or use. | High | Team |

## FR-16 — Attack Director (new)

Table 19: Functional Requirement FR-16: Attack Director

| FR-ID | Module | Description | Priority | Source |
|---|---|---|---|---|
| FR-16 | Attack Director | On entering a location the server shall choose the next attack: unplayed scenarios first, then those not yet blocked, never the one just finished, weighted towards the attack types the player blocks least often and towards scenarios linked to flags the player carries (for example a weak password). | High | Game design |
| FR-16a | Attack Director | A new player shall meet the location's tutorial scenario first; scenarios may require others to be completed first. | Medium | Game design |
| FR-16b | Attack Director | The chosen variant and its staging shall be sent to the client without the correct answers, evidence flags or pass thresholds. | High | Security |
| FR-16c | Attack Director | The server shall judge every response and mini-game result, compute stars, XP and meter changes, and reject results that are malformed, too fast or for an encounter that is not active. | High | Security |

## FR-17 — Mini-games (new)

Table 20: Functional Requirement FR-17: Mini-games

| FR-ID | Module | Description | Priority | Source |
|---|---|---|---|---|
| FR-17 | Mini-games | The system shall provide 2D mini-games launched from an attack: Router Setup, Password Forge, Red-Flag Hunt, Log Detective, Packet Firewall, Network Isolator, Patch Rush, Segment the Plant and Ransomware Recovery. | High | Team |
| FR-17a | Mini-games | Each mini-game shall last 60–120 seconds, offer Easy/Normal/Hard levels (Hard in New Game+) and show how to play before it starts. | Medium | Game design |
| FR-17b | Mini-games | The client shall send a summary (score, duration, events, picks); the server shall re-score games whose answers it owns (Red-Flag Hunt, Log Detective, Patch Rush) and check plausibility for the rest. | High | Security |
| FR-17c | Mini-games | Mini-games shall be playable with a mouse, a keyboard and touch. | High | Accessibility / Mobile |

## FR-18 — Consequences and Upgrades (new)

Table 21: Functional Requirement FR-18: Consequences and Upgrades

| FR-ID | Module | Description | Priority | Source |
|---|---|---|---|---|
| FR-18 | Consequences | The system shall track three meters per player — Security Health, Bank Balance (rupees) and Privacy — that a breach lowers by the scenario's stated amounts and that persist between sessions. | High | Game design |
| FR-18a | Consequences | A breach may add flags (for example a leaked card) that make related attacks more likely; Security Health at zero shall restore it to 50 and serve the same attack again. | Medium | Game design |
| FR-18b | Upgrades | Once SecureBank is unlocked, the player shall be able to buy upgrades (password manager, VPN, security key, antivirus) with Bank Balance; each upgrade shall reduce the damage of listed scenarios or clear a flag, and the debrief shall say so. | Medium | Game design |
| FR-18c | Consequences | After the final attack the system shall show an ending, a results summary and credits, and offer New Game+ (harder mini-games, no hints). | Low | Game design |

## FR-19 — Mobile Game (new)

Table 22: Functional Requirement FR-19: Mobile Game

| FR-ID | Module | Description | Priority | Source |
|---|---|---|---|---|
| FR-19 | Mobile Game | The mobile app (Expo) shall play the same web game full screen in landscape inside a WebView, with native loading, error and retry states. | High | Team / Supervisor |
| FR-19a | Mobile Game | The app shall pass the Firebase ID token to the game over the WebView bridge after a nonce handshake, never in the URL, and refresh it when it expires. | High | Security |
| FR-19b | Mobile Game | Sending the app to the background or pressing Back shall pause the game; returning shall resume it. | Medium | Mobile |
| FR-19c | Mobile Game | Inside the app the game shall choose a phone quality preset (no shadows, pixel ratio ≤ 1.5, fewer characters, smaller textures, shorter draw distance) targeting 30 fps on a mid-range Android phone. | Medium | Performance |
| FR-19d | Mobile Game | The app's dashboard, profile and leaderboard shall read server data only; the app shall not score anything itself. | High | Security |

---

## Additional requirements delivered in Phase 2

These grew out of the SRS's non-functional requirements; they can be added as
FR-20 and FR-21 or kept under 2.4 (Usability) and the Evaluation chapter.

| FR-ID | Module | Description | Priority | Source |
|---|---|---|---|---|
| FR-20 | Accessibility | The system shall provide subtitles for voices and sound cues, a colour-safe palette (status never shown by colour alone), a reduce-motion mode (no shake, no flashing above 3 Hz), a text-size option, remappable keys and keyboard-only menus; settings shall be saved to the player's account. | Medium | Usability (2.4.3) |
| FR-21 | Awareness Study | The system shall ask consenting new players a 15-question awareness quiz before their first attack and again after a 30-minute session (and at least 3 attacks), in randomised order, never during gameplay; store results per player with timestamps; and give administrators anonymised CSV export and a summary with a paired t-test. | High | SRS objective (measurable improvement) |

## 2.5 Requirements summary — new rows

| ID | Requirement | Priority | Status |
|---|---|---|---|
| FR-04 | 3D open-world city with 7 locations | High | Implemented |
| FR-05 | Admin-reviewed AI scenario variants | High | Implemented |
| FR-07 | Banking, corporate, healthcare and industrial (ICS) locations | High | Implemented |
| FR-15 | Movement and camera, touch controls, remappable keys | High | Implemented |
| FR-16 | Attack Director | High | Implemented |
| FR-17 | Mini-games (9) | High | Implemented |
| FR-18 | Consequences, upgrades, ending, New Game+ | Medium | Implemented |
| FR-19 | Mobile game in a WebView | High | Implemented |
| FR-20 | Accessibility | Medium | Implemented |
| FR-21 | Awareness study | High | Implemented (**TODO: study run**) |
