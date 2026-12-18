// The label of the key bound to an action ("E", "Left Shift"…), live.
import { useSettingsStore } from "../store/settingsStore";
import { keyLabel, DEFAULT_KEYS } from "../player/keyBindings";

export const useKeyLabel = (action) => keyLabel(useSettingsStore((s) => s.keys?.[action] ?? DEFAULT_KEYS[action]));
