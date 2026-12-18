// Keeps the player's settings in step with their profile while signed in.
import { useEffect } from "react";
import { useAuth } from "../hooks/useAuth";
import { startSettingsSync } from "../services/settingsSync";

export default function SettingsSync() {
  const uid = useAuth()?.user?.uid ?? null;
  useEffect(() => (uid ? startSettingsSync() : undefined), [uid]);
  return null;
}
