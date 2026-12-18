// ============================================================
// TouchControls.jsx — on-screen controls for touch devices
// (Phase 9), shown only while playing:
//   left half      virtual joystick: it appears under the thumb;
//                  push past 85% to run
//   right half     drag to look around
//   action button  the nearest object's verb (Inspect, Talk, Use…)
//   jump, pause    small buttons; the phone button is the HUD's
// Each control follows its own finger (pointer capture), so the
// player can walk and look at the same time.
// ============================================================

import { useRef, useState } from "react";
import EventBus from "../engine/EventBus";
import { EVENTS } from "../engine/events";
import { useWorldStore } from "../store/worldStore";
import { joystickAxis, knobOffset, setStick, addTouchLook, queueTouchJump } from "../player/touchInput";

const RADIUS = 56; // joystick base, CSS px
const KNOB = 26;
const REST = { x: 96, y: 96 }; // where the idle stick is drawn, from the bottom-left

/** Keep following this finger outside the element. Throws for a pointer that is already gone. */
function capture(e) {
  try {
    e.currentTarget.setPointerCapture(e.pointerId);
  } catch {
    /* the touch ended or was cancelled: nothing to follow */
  }
}

function Joystick() {
  const zone = useRef(null);
  const [stick, setStickUi] = useState(null); // { cx, cy, kx, ky } relative to the zone, for drawing
  const pointer = useRef(null);
  // The base's centre lives in a ref: a move can arrive before React
  // has re-rendered after the press.
  const origin = useRef(null);

  const update = (e) => {
    const o = origin.current;
    const rect = zone.current.getBoundingClientRect();
    const dx = e.clientX - rect.left - o.cx;
    const dy = e.clientY - rect.top - o.cy;
    setStick(joystickAxis(dx, dy, RADIUS));
    const k = knobOffset(dx, dy, RADIUS);
    setStickUi({ ...o, kx: k.x, ky: k.y });
  };

  const onDown = (e) => {
    if (pointer.current !== null) return;
    pointer.current = e.pointerId;
    capture(e);
    const rect = zone.current.getBoundingClientRect();
    // Keep the whole base on screen.
    const cx = Math.max(RADIUS + 8, Math.min(rect.width - RADIUS - 8, e.clientX - rect.left));
    const cy = Math.max(RADIUS + 8, Math.min(rect.height - RADIUS - 8, e.clientY - rect.top));
    origin.current = { cx, cy };
    update(e);
  };
  const onMove = (e) => {
    if (e.pointerId !== pointer.current || !origin.current) return;
    update(e);
  };
  const onUp = (e) => {
    if (e.pointerId !== pointer.current) return;
    pointer.current = null;
    origin.current = null;
    setStick({ x: 0, y: 0, magnitude: 0 });
    setStickUi(null);
  };

  const base = stick ?? { cx: REST.x, cy: null, kx: 0, ky: 0 };
  return (
    <div
      ref={zone}
      data-testid="touch-joystick"
      className="pointer-events-auto absolute bottom-0 left-0 h-[65%] w-[45%] touch-none"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      <div
        className={`absolute rounded-full border-2 border-white/40 bg-slate-950/35 ${stick ? "" : "opacity-60"}`}
        style={{
          width: RADIUS * 2,
          height: RADIUS * 2,
          left: base.cx - RADIUS,
          ...(base.cy === null ? { bottom: REST.y - RADIUS } : { top: base.cy - RADIUS }),
        }}
      >
        <div
          className="absolute rounded-full bg-white/80 shadow-lg"
          style={{ width: KNOB * 2, height: KNOB * 2, left: RADIUS - KNOB + base.kx, top: RADIUS - KNOB + base.ky }}
        />
      </div>
    </div>
  );
}

function LookZone() {
  const last = useRef(null); // { id, x, y }
  const onDown = (e) => {
    if (last.current) return;
    capture(e);
    last.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  const onMove = (e) => {
    const l = last.current;
    if (!l || l.id !== e.pointerId) return;
    addTouchLook(e.clientX - l.x, e.clientY - l.y);
    last.current = { id: l.id, x: e.clientX, y: e.clientY };
  };
  const onUp = (e) => {
    if (last.current?.id === e.pointerId) last.current = null;
  };
  return (
    <div
      data-testid="touch-look"
      className="pointer-events-auto absolute inset-y-0 right-0 w-[55%] touch-none"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    />
  );
}

/** Small round button; fires on pointerdown so it feels instant. */
function RoundButton({ label, onPress, className = "", children }) {
  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onPress();
      }}
      className={`pointer-events-auto absolute flex touch-none items-center justify-center rounded-full shadow-xl ring-1 select-none ${className}`}
    >
      {children}
    </button>
  );
}

function ActionButton() {
  const prompt = useWorldStore((s) => s.prompt);
  const [verb, ...rest] = (prompt?.text ?? "").split(" ");
  return (
    <div className="absolute bottom-[88px] right-[92px] flex flex-col items-center">
      {prompt && (
        <span className="mb-1.5 max-w-[150px] truncate rounded-full bg-slate-950/80 px-2.5 py-0.5 text-[11px] text-slate-100">{rest.join(" ")}</span>
      )}
      <button
        type="button"
        disabled={!prompt}
        aria-label={prompt ? prompt.text : "Nothing to use here"}
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (prompt) EventBus.emit(EVENTS.INTERACT_REQUEST);
        }}
        className={`pointer-events-auto flex h-[72px] w-[72px] touch-none items-center justify-center rounded-full text-sm font-bold shadow-xl ring-2 select-none ${
          prompt ? "bg-sky-500 text-slate-950 ring-sky-300" : "bg-slate-900/60 text-slate-500 ring-slate-600"
        }`}
      >
        {prompt ? verb : "Use"}
      </button>
    </div>
  );
}

export default function TouchControls() {
  return (
    <>
      <LookZone />
      <Joystick />
      <ActionButton />
      <RoundButton label="Jump" onPress={queueTouchJump} className="bottom-[92px] right-5 h-12 w-12 bg-slate-900/80 text-lg text-slate-100 ring-slate-600">
        ⤒
      </RoundButton>
      <RoundButton label="Pause" onPress={() => EventBus.emit(EVENTS.PAUSE)} className="right-3 top-3 h-11 w-11 bg-slate-950/80 text-base text-slate-100 ring-slate-600">
        ❚❚
      </RoundButton>
    </>
  );
}
