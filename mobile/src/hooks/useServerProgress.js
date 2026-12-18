// ============================================================
// useServerProgress — the player's CyberCity progress from the
// API (GET /api/world/state), refreshed whenever the screen gains
// focus, e.g. after closing the game.
// ============================================================

import { useCallback, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { fetchWorldState } from "../services/api";

export function summarizeWorld(world) {
  const locations = world?.locations ?? [];
  const stars = Object.values(world?.stars ?? {}).reduce((a, b) => a + (Number(b) || 0), 0);
  return {
    level: world?.level ?? 1,
    totalScore: world?.totalScore ?? 0,
    blocked: locations.reduce((a, l) => a + (l.completed || 0), 0),
    total: locations.reduce((a, l) => a + (l.total || 0), 0),
    stars,
    locations,
    upgrades: world?.upgrades ?? [],
    gameComplete: Boolean(world?.gameComplete),
  };
}

export function useServerProgress() {
  const [world, setWorld] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      setWorld(await fetchWorldState());
      setError(null);
    } catch (err) {
      setError(err.message || "Could not load your progress.");
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  return { progress: world ? summarizeWorld(world) : null, error, loading, refresh };
}
