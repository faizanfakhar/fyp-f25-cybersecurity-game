// ============================================================
// tutorialStore.js — intro and tutorial progress for this session
// (rules in systems/tutorial.js). Whether it was finished or
// skipped is remembered on this device, per account (setOwner); it is
// not a scored field.
// ============================================================

import { create } from "zustand";
import { storageKey, STEPS, advance, needsTutorial } from "../systems/tutorial";

let owner = null; // uid of the signed-in player (setOwner)

const read = () => {
  try {
    return window.localStorage.getItem(storageKey(owner));
  } catch {
    return null;
  }
};
const write = (value) => {
  try {
    window.localStorage.setItem(storageKey(owner), value);
  } catch {
    /* private mode: it simply shows again next time */
  }
};

const initialState = () => ({
  decided: false, // world state arrived and we know whether to run it
  wanted: false, // this player should get the intro + tutorial
  intro: "off", // off | playing | done
  caption: 0,
  step: null, // index into STEPS, null = not running
  finished: false, // just completed this session (for the closing card)
});

export const useTutorialStore = create((set, get) => ({
  ...initialState(),

  /** Whose progress this is (call before decide). */
  setOwner: (uid) => {
    owner = uid ?? null;
  },
  /** Called once the server's world state is known. */
  decide: (stars) => {
    if (get().decided) return;
    set({ decided: true, wanted: needsTutorial({ stored: read(), stars }) });
  },
  startIntro: () => set({ intro: "playing", caption: 0 }),
  setCaption: (caption) => set({ caption }),
  endIntro: () => set({ intro: "done" }),
  startSteps: () => set({ step: 0 }),
  /** Feed a game event; finishing the last step remembers it. */
  observe: (event) => {
    const { step } = get();
    const next = advance(step, event);
    if (next === step) return;
    if (next >= STEPS.length) {
      write("done");
      set({ step: null, wanted: false, finished: true });
    } else {
      set({ step: next });
    }
  },
  skip: () => {
    write("skipped");
    set({ step: null, wanted: false, intro: "done" });
  },
  reset: () => set(initialState()),
}));
