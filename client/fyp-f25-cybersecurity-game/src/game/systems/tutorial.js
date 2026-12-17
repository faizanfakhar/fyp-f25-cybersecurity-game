// ============================================================
// tutorial.js — the opening sequence and the in-world tutorial.
// Pure and tested; tutorialStore holds the state, the scene plays
// the camera shots and TutorialCoach shows the cards.
//
//   intro:    3–4 caption lines while the camera pans the street
//   tutorial: move → go home → press E on something → open the
//             phone → deal with the first attack (the parcel SMS
//             the Director serves new players first)
//
// New players see both; returning players (any stars, or the
// tutorial finished or skipped on this device) see neither.
// ============================================================

export const STORAGE_KEY = "cybercity.tutorial.v1";

/** Where this player's "done / skipped" is kept: per account, so a new account on a shared device still gets the intro. */
export const storageKey = (uid) => (uid ? `${STORAGE_KEY}:${uid}` : STORAGE_KEY);

export const INTRO_CAPTIONS = Object.freeze([
  "Welcome to CyberCity: shops, a bank, a hospital, a power plant… and people who want what's yours.",
  "Here, attacks look like everyday life: a text, a phone call, a sticker on a meter, a USB stick on the pavement.",
  "You can't stop every attacker. You can learn to spot them.",
  "It starts at home. Your phone is already buzzing.",
]);

export const CAPTION_MS = 4200;

/** Camera shots for the intro, in CityScene world space. */
export function introShots(homeDoor) {
  return [
    { position: [-98, 13, 0], lookAt: [-30, 2, 0] }, // down the whole street
    { position: [-28, 5, 6], lookAt: [-38, 1.5, -10] }, // café terrace
    { position: [17, 4, -3], lookAt: [21, 1.3, -11.4] }, // SecureBank's ATM
    { position: [homeDoor.x + 5, 3.2, homeDoor.z - 9], lookAt: [homeDoor.x, 2, homeDoor.z] }, // your front door
  ];
}

export const STEPS = Object.freeze([
  {
    id: "move",
    title: "Move",
    text: "Walk with W A S D and look around with the mouse. Hold Shift to run.",
    done: (e) => e.type === "moved" && e.distance >= 4,
  },
  {
    id: "enter",
    title: "Go home",
    text: "Your apartment is right here: step on the glowing door pad to go inside.",
    done: (e) => e.type === "location" && e.id === "home",
  },
  {
    id: "interact",
    title: "Look around",
    text: "Walk up to the laptop, the router or the home phone and press E.",
    done: (e) => e.type === "interact",
  },
  {
    id: "phone",
    title: "Your phone",
    text: "Press P (or tap 📱) to open your phone. Attacks often arrive there.",
    done: (e) => e.type === "phone",
  },
  {
    id: "attack",
    title: "Your first attack",
    text: "When a message arrives, open it in Messages. Watch for the amber Cyber Sense glow, read carefully, then decide.",
    done: (e) => e.type === "encounter-done",
  },
]);

/**
 * Advance through every step this event completes.
 * @param {number|null} index current step (null = not running)
 * @returns {number|null} next index; STEPS.length means finished
 */
export function advance(index, event) {
  if (index === null || index >= STEPS.length) return index;
  return STEPS[index].done(event) ? index + 1 : index;
}

/**
 * Should a player get the intro and tutorial?
 * @param {{ stored: string|null, stars: object|undefined }} p
 */
export function needsTutorial({ stored, stars }) {
  if (stored === "done" || stored === "skipped") return false;
  return !stars || Object.keys(stars).length === 0;
}
