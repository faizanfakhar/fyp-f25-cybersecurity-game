// Frame stats (fps, draw calls, triangles) from the 3D scenes: dev builds,
// or ?fps=1. On touch screens it sits left of the pause button.
import { useEffect, useState } from "react";
import EventBus from "../engine/EventBus";
import { EVENTS } from "../engine/events";

export default function FpsCounter({ shifted = false }) {
  const [stats, setStats] = useState(null);
  useEffect(() => EventBus.on(EVENTS.STATS, setStats), []);
  if (!stats) return null;
  return (
    <div className={`pointer-events-none absolute top-3 ${shifted ? "right-16" : "right-3"} rounded-md bg-black/60 px-2 py-1 font-mono text-[11px] leading-4 text-emerald-300`}>
      <div>{stats.fps} fps</div>
      <div>{stats.drawCalls} calls</div>
      <div>{(stats.triangles / 1000).toFixed(1)}k tris</div>
      {stats.quality && <div>{stats.quality}</div>}
    </div>
  );
}
