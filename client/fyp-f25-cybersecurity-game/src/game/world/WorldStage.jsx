// ============================================================
// 3D stage behind the mission UI.
//
// It is purely presentational: it reacts to props (phase, item index,
// answer outcome) and never gates the mission flow, because the server
// times answers from the previous response.
//
//   briefing  : wide street shot, hacker waits down the road
//   playing   : each item sends a hacker walking in to the counter
//   outcome   : correct -> attack blocked, hacker retreats
//               wrong   -> alarm, breach effect at the counter
// ============================================================

import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { Humanoid } from "./Characters";
import { Scene, themeFor } from "./Environment";

export const webglSupported = () => {
  try {
    const canvas = document.createElement("canvas");
    return !!(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
};

const ATTACK_ICON = { email: "📧", webpage: "🌐", siem: "🛰️", access: "🩺" };
const HACKER_COLORS = ["#7f1d1d", "#4c1d95", "#14532d", "#78350f", "#1e3a8a"];

const SPEED = 3; // metres per second
const COUNTER_Z = -5.1;
const STREET_START = new THREE.Vector3(-17, 0, 3);
const DOOR_OUT = new THREE.Vector3(0, 0, 3);
const DOOR = new THREE.Vector3(0, 0, 0.6);
const AT_COUNTER = new THREE.Vector3(0, 0, COUNTER_Z);
const EXIT_AWAY = new THREE.Vector3(17, 0, 3);

const pathIn = (fromStreet) =>
  fromStreet ? [STREET_START, DOOR_OUT, DOOR, AT_COUNTER] : [DOOR.clone(), AT_COUNTER];
const pathOut = [DOOR, DOOR_OUT, EXIT_AWAY];

// ─── Hacker: walks a path, then idles/ reacts ────────────────
function Hacker({ visit, fromStreet, outcome, kind, onPosition }) {
  const ref = useRef();
  const state = useRef({ path: [], seg: 0, mode: "in" });
  const [walking, setWalking] = useState(true);
  const [mode, setMode] = useState("in"); // in | counter | out | breach
  const color = HACKER_COLORS[visit % HACKER_COLORS.length];

  // New visit => restart from the street (first) or the door.
  useEffect(() => {
    const path = pathIn(fromStreet);
    state.current = { path, seg: 1, mode: "in" };
    ref.current?.position.copy(path[0]);
    setMode("in");
    setWalking(true);
  }, [visit, fromStreet]);

  // Outcome => retreat (blocked) or stay and breach (failed).
  useEffect(() => {
    if (!outcome) return;
    if (outcome === "correct") {
      state.current = { path: pathOut.map((p) => p.clone()), seg: 0, mode: "out" };
      // start from wherever he is now
      state.current.path.unshift(ref.current.position.clone());
      state.current.seg = 1;
      setMode("out");
      setWalking(true);
    } else {
      state.current.mode = "breach";
      setMode("breach");
      setWalking(false);
    }
  }, [outcome]);

  useFrame((_, delta) => {
    const group = ref.current;
    if (!group) return;
    const s = state.current;
    if (s.mode === "in" || s.mode === "out") {
      const target = s.path[s.seg];
      if (!target) return;
      const dir = target.clone().sub(group.position);
      dir.y = 0;
      const dist = dir.length();
      const step = SPEED * Math.min(delta, 0.05);
      if (dist <= step) {
        group.position.copy(target);
        s.seg += 1;
        if (s.seg >= s.path.length) {
          if (s.mode === "in") {
            s.mode = "counter";
            setMode("counter");
            group.rotation.y = Math.PI; // face the teller
          }
          setWalking(false);
        }
      } else {
        dir.normalize();
        group.position.addScaledVector(dir, step);
        const yaw = Math.atan2(dir.x, dir.z);
        group.rotation.y += Math.atan2(Math.sin(yaw - group.rotation.y), Math.cos(yaw - group.rotation.y)) * 0.2;
      }
    }
    onPosition?.(group.position, s.mode);
  });

  const bubble =
    mode === "counter" ? { icon: ATTACK_ICON[kind] || "⚠️", text: "Attack in progress…", tone: "#ef4444" }
    : mode === "breach" ? { icon: "💥", text: "Breach!", tone: "#ef4444" }
    : mode === "out" ? { icon: "🏃", text: "Foiled", tone: "#22c55e" }
    : null;

  return (
    <Humanoid ref={ref} body={color} legs="#0f172a" hood laptop={mode === "counter" || mode === "breach"} walking={walking}>
      {bubble && (
        <Html position={[0, 2.5, 0]} center distanceFactor={9} pointerEvents="none">
          <div style={{
            background: "rgba(13,17,23,.85)", border: `1px solid ${bubble.tone}`, color: "#fff",
            padding: "4px 10px", borderRadius: 999, fontSize: 14, whiteSpace: "nowrap", fontFamily: "system-ui",
          }}>
            {bubble.icon} {bubble.text}
          </div>
        </Html>
      )}
    </Humanoid>
  );
}

// ─── Teller (the player's avatar) ────────────────────────────
function Teller({ outcome }) {
  return (
    <Humanoid position={[0, 0, -7.5]} body="#2563eb" legs="#1e293b">
      {outcome === "correct" && (
        <Html position={[0, 2.5, 0]} center distanceFactor={9} pointerEvents="none">
          <div style={{ background: "rgba(13,17,23,.85)", border: "1px solid #22c55e", color: "#86efac", padding: "4px 10px", borderRadius: 999, fontSize: 14, whiteSpace: "nowrap" }}>
            🛡️ Threat stopped
          </div>
        </Html>
      )}
    </Humanoid>
  );
}

// ─── Citizens strolling on the pavement ──────────────────────
function Citizens() {
  const refs = useRef([]);
  const cfg = useMemo(
    () => [
      { x: -9, z: 4.4, speed: 0.9, color: "#f59e0b", phase: 0 },
      { x: 8, z: 1.8, speed: -0.7, color: "#ec4899", phase: 2 },
      { x: 13, z: 4.6, speed: 0.6, color: "#14b8a6", phase: 4 },
    ],
    []
  );
  useFrame(({ clock }) => {
    refs.current.forEach((g, i) => {
      if (!g) return;
      const c = cfg[i];
      const t = clock.elapsedTime * Math.abs(c.speed) + c.phase;
      const span = 9;
      const x = c.x + Math.sin(t * 0.5) * span;
      const dir = Math.cos(t * 0.5) * Math.sign(c.speed);
      g.position.set(x, 0, c.z);
      g.rotation.y = dir >= 0 ? Math.PI / 2 : -Math.PI / 2;
    });
  });
  return cfg.map((c, i) => (
    <Humanoid key={i} ref={(el) => (refs.current[i] = el)} body={c.color} legs="#374151" walking scale={0.95} />
  ));
}

// ─── Alarm light (wrong answer) ──────────────────────────────
function Alarm({ active }) {
  const light = useRef();
  useFrame(({ clock }) => {
    if (light.current) light.current.intensity = active ? 30 + Math.sin(clock.elapsedTime * 10) * 28 : 0;
  });
  return <pointLight ref={light} position={[0, 3.4, -4]} color="#ef4444" distance={22} intensity={0} />;
}

// ─── Camera director ─────────────────────────────────────────
function Director({ phase, hackerPos }) {
  const { camera, size } = useThree();
  const look = useRef(new THREE.Vector3(0, 2, 0));
  const wide = size.width >= 900; // panel sits on the right on desktop

  useFrame((_, delta) => {
    const k = 1 - Math.pow(0.001, delta); // frame-rate independent smoothing
    let pos;
    let target;
    if (phase === "briefing") {
      pos = new THREE.Vector3(-10, 3.2, 13);
      target = new THREE.Vector3(wide ? 2.5 : 0, 2, 0);
    } else if (hackerPos.current.z > 1.8) {
      const h = hackerPos.current;
      pos = new THREE.Vector3(h.x + 3.5, 2.6, 10.5);
      target = new THREE.Vector3(h.x + (wide ? 2 : 0), 1.4, h.z);
    } else {
      pos = new THREE.Vector3(wide ? 0.5 : 0, 11.5, 8.5);
      target = new THREE.Vector3(wide ? 3.6 : 0, 0.3, -5);
    }
    camera.position.lerp(pos, k * 0.9);
    look.current.lerp(target, k);
    camera.lookAt(look.current);
  });
  return null;
}

function World({ module, kind, phase, itemIndex, outcome, onStatus }) {
  const theme = themeFor(module);
  const hackerPos = useRef(new THREE.Vector3(...STREET_START.toArray()));
  const modeRef = useRef("in");
  const lastStatus = useRef("");

  // He starts walking during the briefing, so the opening shot is the approach.
  const visit = itemIndex + 1;
  const fromStreet = itemIndex === 0;

  const report = (position, mode) => {
    hackerPos.current.copy(position);
    modeRef.current = mode;
    if (mode !== lastStatus.current) {
      lastStatus.current = mode;
      onStatus?.(mode);
    }
  };

  return (
    <>
      <color attach="background" args={["#0b1020"]} />
      <fog attach="fog" args={["#0b1020", 28, 80]} />
      <hemisphereLight args={["#93c5fd", "#1f2937", 0.55]} />
      <directionalLight position={[8, 14, 10]} intensity={1.1} castShadow />
      <Scene theme={theme} />
      <Teller outcome={outcome} />
      <Citizens />
      <Alarm active={outcome === "wrong"} />
      <Hacker visit={visit} fromStreet={fromStreet} outcome={outcome} kind={kind} onPosition={report} />
      <Director phase={phase} hackerPos={hackerPos} />
    </>
  );
}

const CAPTION = {
  in: "A suspicious figure is heading for the building…",
  counter: "The attacker is at the counter. Handle it correctly.",
  breach: "Alarm! The attack got through.",
  out: "Attack blocked — the intruder retreats.",
};

export default function WorldStage({ module, kind, phase, itemIndex = 0, outcome = null }) {
  const [status, setStatus] = useState("in");
  return (
    <div className="fixed inset-0 z-0" aria-hidden="true">
      <Canvas shadows dpr={[1, 1.5]} camera={{ position: [-10, 3.2, 13], fov: 50 }} gl={{ antialias: true }}>
        <World module={module} kind={kind} phase={phase} itemIndex={itemIndex} outcome={outcome} onStatus={setStatus} />
      </Canvas>
      {outcome === "wrong" && (
        <div className="absolute inset-0 pointer-events-none animate-pulse"
          style={{ boxShadow: "inset 0 0 160px 40px rgba(239,68,68,.55)" }} />
      )}
      {phase === "playing" && (
        <div className="absolute bottom-4 left-4 bg-black/60 border border-white/10 text-white text-xs px-3 py-2 rounded-lg backdrop-blur">
          {CAPTION[outcome === "wrong" ? "breach" : outcome === "correct" ? "out" : status] || CAPTION.in}
        </div>
      )}
    </div>
  );
}
