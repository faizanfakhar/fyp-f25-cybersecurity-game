// ============================================================
// DialogueOverlay.jsx — Talk (T) defence: the caller's lines type
// out, the player picks one of 2–4 replies; some lines have a
// countdown, and when it runs out the server's timeout choice is
// sent for them. The server walks the tree and says what comes next.
// A voice-note caller (#12) shows a waveform: Play reads the line in
// a flat synthetic voice (speechSynthesis, if the browser has it), and
// the typed text is its transcript.
// ============================================================

import { useEffect, useRef, useState } from "react";
import { Card, Header, ErrorLine } from "./common";
import { respond, useSending } from "./actions";

const CHARS_PER_SEC = 55;

function useTypewriter(text) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    setShown(0);
    const started = performance.now();
    const id = setInterval(() => {
      const n = Math.min(text.length, Math.floor(((performance.now() - started) / 1000) * CHARS_PER_SEC));
      setShown(n);
      if (n >= text.length) clearInterval(id);
    }, 30);
    return () => clearInterval(id);
  }, [text]);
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

function VoiceNote({ text }) {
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
          {node.speaker !== "caller" ? "💭" : caller.voiceNote ? "🎤" : "📞"}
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

      {caller.voiceNote && node.speaker === "caller" && <VoiceNote key={node.id} text={node.text} />}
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
