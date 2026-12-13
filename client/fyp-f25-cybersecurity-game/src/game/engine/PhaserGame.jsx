// ============================================================
// PhaserGame.jsx — mounts the Phaser game in a full-size div and
// destroys it on unmount. Safe under React StrictMode (effects run
// twice in dev) and route changes: a cancelled flag stops a slow
// dynamic import from creating a game after the component is gone.
// ============================================================

import { useEffect, useRef } from "react";
import { GAME_CONTAINER_ID } from "./constants";
import { useSessionStore } from "../store/sessionStore";
import { useWorldStore } from "../store/worldStore";
import { usePhoneStore } from "../store/phoneStore";

export default function PhaserGame({ className = "" }) {
  const containerRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    let destroyGame = null;
    // A fresh game: no half-finished fade or open phone from last time.
    useSessionStore.getState().reset();
    useWorldStore.getState().reset();
    usePhoneStore.getState().reset();

    import("./createGame")
      .then(({ createGame }) => {
        if (cancelled || !containerRef.current) return;
        destroyGame = createGame(containerRef.current);
      })
      .catch((err) => {
        if (!cancelled) useSessionStore.getState().fail(err?.message || "Could not start the game");
      });

    return () => {
      cancelled = true;
      destroyGame?.();
      destroyGame = null;
    };
  }, []);

  return (
    <div
      ref={containerRef}
      id={GAME_CONTAINER_ID}
      className={`absolute inset-0 overflow-hidden bg-slate-950 ${className}`}
    />
  );
}
