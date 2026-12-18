// ============================================================
// DialogueOverlay.jsx — Talk (T) defence: the caller's lines type
// out, the player picks one of 2–4 replies; some lines have a
// countdown, and when it runs out the server's timeout choice is
// sent for them. The server walks the tree and says what comes next.
// A voice-note caller (#12) shows a waveform: Play reads the line in
// a flat synthetic voice (speechSynthesis, if the browser has it), and
// the typed text is its transcript.
// A video caller (#20, deepfake) shows a stylised call window: an
// obviously drawn avatar whose glitches are the red flags (the mouth
// moves out of step with the words, it never blinks, and its edges
// shimmer and smear).
// ============================================================

import { useEffect, useRef, useState } from "react";
import { Card, Header, ErrorLine } from "./common";
import { respond, useSending } from "./actions";
import { caption } from "../../store/captionStore";
import { useSettingsStore } from "../../store/settingsStore";

const CHARS_PER_SEC = 55;

function useTypewriter(text) {
  const [shown, setShown] = useState(0);
  const instant = useSettingsStore((s) => s.reducedMotion);
  useEffect(() => {
    // Reduced motion: the whole line at once, no typing effect.
    if (instant) {
      setShown(text.length);
      return undefined;
    }
    setShown(0);
    const started = performance.now();
    const id = setInterval(() => {
      const n = Math.min(text.length, Math.floor(((performance.now() - started) / 1000) * CHARS_PER_SEC));
      setShown(n);
      if (n >= text.length) clearInterval(id);
    }, 30);
    return () => clearInterval(id);
  }, [text, instant]);
  return { typed: text.slice(0, shown), done: shown >= text.length, skip: () => setShown(text.length) };
}

function Countdown({ seconds, onExpire, nodeId }) {
  const [left, setLeft] = useState(seconds);
  const fired = useRef(false);
  const expire = useRef(onExpire);
  useEffect(() => {
    expire.current = onExpire;
  }, [onExpire]);
  // Restarts only for a new node, not when the parent re-renders.
  useEffect(() => {
    fired.current = false;
    setLeft(seconds);
    const end = performance.now() + seconds * 1000;
    const id = setInterval(() => {
      const l = Math.max(0, (end - performance.now()) / 1000);
      setLeft(l);
      if (l <= 0 && !fired.current) {
        fired.current = true;
        clearInterval(id);
        expire.current();
      }
    }, 100);
    return () => clearInterval(id);
  }, [nodeId, seconds]);
  return (
    <div className="mt-3" aria-label={`${Math.ceil(left)} seconds left`}>
      <div className="h-1.5 overflow-hidden rounded-full bg-slate-700">
        <div className="h-full bg-amber-400 transition-[width] duration-100" style={{ width: `${(left / seconds) * 100}%` }} />
      </div>
      <p className="mt-1 text-right text-[11px] tabular-nums text-amber-300">{Math.ceil(left)} s</p>
    </div>
  );
}

const BARS = [3, 6, 9, 5, 11, 14, 8, 4, 10, 13, 7, 12, 5, 9, 15, 6, 3, 8, 11, 4, 7, 13, 9, 5, 10, 6, 12, 4];

function VoiceNote({ text, speaker }) {
  const [playing, setPlaying] = useState(false);
  const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;
  useEffect(() => () => canSpeak && window.speechSynthesis.cancel(), [canSpeak]);
  const play = () => {
    if (!canSpeak) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.05;
    u.pitch = 0.55; // a flat, slightly off voice: it is a clone
    u.onend = () => setPlaying(false);
    u.onerror = () => setPlaying(false);
    setPlaying(true);
    caption(text, { speaker }); // subtitles for the synthetic voice
    window.speechSynthesis.speak(u);
  };
  return (
    <div className="mt-3 flex items-center gap-3 rounded-xl bg-emerald-900/30 p-3 ring-1 ring-emerald-700/40">
      <button
        type="button"
        onClick={play}
        disabled={!canSpeak}
        aria-label="Play voice note"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
      >
        {playing ? "■" : "▶"}
      </button>
      <div className="flex h-8 flex-1 items-center gap-[3px]" aria-hidden>
        {BARS.map((h, i) => (
          <span
            key={i}
            className={`w-1 rounded-full bg-emerald-300/80 ${playing ? "animate-pulse" : ""}`}
            style={{ height: `${h * 2}px`, animationDelay: `${(i % 7) * 90}ms` }}
          />
        ))}
      </div>
      <span className="text-xs tabular-nums text-emerald-200">0:14</span>
    </div>
  );
}

const VIDEO_CSS = `
@keyframes cc-mouth { 0%,100% { transform: scaleY(0.25) } 30% { transform: scaleY(1) } 55% { transform: scaleY(0.4) } 75% { transform: scaleY(0.9) } }
@keyframes cc-edge { 0%,100% { filter: blur(0.6px); transform: translateX(0) } 47% { filter: blur(0.6px); transform: translateX(0) } 50% { filter: blur(2.5px) hue-rotate(40deg); transform: translateX(3px) } 53% { filter: blur(1.2px); transform: translateX(-2px) } }
@keyframes cc-scan { from { background-position: 0 0 } to { background-position: 0 8px } }
`;

/** Stylised deepfake call window. `talking` follows the typewriter, but the mouth runs late. */
function VideoCall({ name, talking }) {
  const [lagged, setLagged] = useState(false);
  const calm = useSettingsStore((s) => s.reducedMotion);
  // Lip-sync is off: the mouth starts ~0.7 s after the words and keeps moving after they stop.
  useEffect(() => {
    const id = setTimeout(() => setLagged(talking), talking ? 700 : 1100);
    return () => clearTimeout(id);
  }, [talking]);
  return (
    <div className="relative mt-3 overflow-hidden rounded-xl bg-gradient-to-b from-slate-700 to-slate-900 ring-1 ring-slate-600" style={{ height: 168 }}>
      <style>{VIDEO_CSS}</style>
      <div className="absolute left-2 top-2 flex items-center gap-1.5 rounded bg-black/50 px-2 py-0.5 text-[10px] text-slate-200">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" /> {name} · video
      </div>
      <div className="absolute right-2 top-2 rounded bg-black/50 px-2 py-0.5 text-[10px] text-amber-300">📶 poor connection</div>
      {/* The avatar: flat shapes, deliberately not a real face. */}
      <svg viewBox="0 0 120 120" className="absolute left-1/2 top-3 h-40 -translate-x-1/2" style={calm ? { filter: "blur(1.2px)" } : { animation: "cc-edge 2.6s infinite" }} aria-hidden>
        <rect x="22" y="92" width="76" height="40" rx="18" fill="#1e293b" />
        <polygon points="52,92 60,108 68,92" fill="#e2e8f0" />
        <ellipse cx="60" cy="56" rx="28" ry="34" fill="#c8a27c" />
        <path d="M32 46 Q34 18 60 20 Q86 18 88 46 Q80 32 60 32 Q40 32 32 46Z" fill="#334155" />
        {/* Eyes that never blink. */}
        <circle cx="49" cy="54" r="3.4" fill="#0f172a" />
        <circle cx="71" cy="54" r="3.4" fill="#0f172a" />
        <ellipse className="motion-essential" cx="60" cy="76" rx="8" ry="4" fill="#7f1d1d" style={{ transformOrigin: "60px 76px", animation: lagged ? "cc-mouth 0.38s infinite" : "none", transform: lagged ? undefined : "scaleY(0.25)" }} />
      </svg>
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{ backgroundImage: "repeating-linear-gradient(0deg, #fff 0 1px, transparent 1px 4px)", animation: "cc-scan 0.6s linear infinite" }}
      />
      <div className="absolute bottom-2 right-2 h-10 w-14 rounded bg-slate-800 ring-1 ring-slate-500 text-center text-[9px] leading-10 text-slate-400">You</div>
    </div>
  );
}

export default function DialogueOverlay({ active, talk }) {
  const { caller } = active.defence;
  const node = talk.node;
  const sending = useSending();
  const { typed, done, skip } = useTypewriter(node.text);
  const choose = (choiceId) => !sending && respond({ nodeId: node.id, choiceId });

  return (
    <Card label={active.title}>
      <Header active={active} />
      <div className="flex items-center gap-3 rounded-xl bg-slate-800 p-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-700 text-xl" aria-hidden>
          {node.speaker !== "caller" ? "💭" : caller.voiceNote ? "🎤" : caller.video ? "📹" : "📞"}
        </div>
        <div>
          <div className="text-sm font-semibold">{caller.name}</div>
          <div className="text-xs text-slate-400">{caller.role}</div>
        </div>
      </div>

      {talk.transcript.length > 0 && (
        <ol className="mt-3 max-h-36 space-y-1.5 overflow-y-auto text-xs">
          {talk.transcript.map((line, i) => (
            <li key={i} className={line.you ? "text-right text-sky-300" : "text-slate-400"}>
              {line.text}
            </li>
          ))}
        </ol>
      )}

      {caller.video && <VideoCall name={caller.name} talking={node.speaker === "caller" && !done} />}
      {caller.voiceNote && node.speaker === "caller" && <VoiceNote key={node.id} text={node.text} speaker={caller.name} />}
      {caller.voiceNote && node.speaker === "caller" && <p className="mt-2 text-[11px] uppercase tracking-wide text-slate-500">Transcript</p>}

      <button type="button" onClick={skip} className="mt-3 block w-full rounded-xl bg-slate-800/60 p-3 text-left text-sm leading-relaxed" aria-live="polite">
        {typed}
        {!done && <span className="animate-pulse">▍</span>}
      </button>

      {node.timerSec && done && node.timeoutChoice && (
        <Countdown seconds={node.timerSec} nodeId={node.id} onExpire={() => choose(node.timeoutChoice)} />
      )}

      <ul className={`mt-3 space-y-2 transition-opacity ${done ? "opacity-100" : "pointer-events-none opacity-0"}`}>
        {node.choices.map((c, i) => (
          <li key={c.id}>
            <button
              type="button"
              disabled={!done || sending}
              onClick={() => choose(c.id)}
              className="w-full rounded-lg bg-slate-800 px-3 py-2.5 text-left text-sm ring-1 ring-slate-700 hover:ring-sky-400 disabled:opacity-50"
            >
              <span className="mr-2 text-xs text-slate-500">{i + 1}</span>
              {c.text}
            </button>
          </li>
        ))}
      </ul>
      <ErrorLine />
    </Card>
  );
}
