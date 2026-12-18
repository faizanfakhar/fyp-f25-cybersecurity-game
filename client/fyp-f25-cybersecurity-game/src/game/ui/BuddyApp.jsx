// ============================================================
// BuddyApp.jsx — Cyber Buddy, the phone's AI helper (Phase 8).
// Ask about staying safe; suggested questions to start, a typing
// indicator while it thinks, and a clear note that answers are
// AI-generated. During an attack it coaches, it never answers for you
// (the server makes sure of that).
// ============================================================

import { useEffect, useRef, useState } from "react";
import { MAX_QUESTION, SUGGESTED, useBuddyStore } from "../store/buddyStore";
import { usePlayerStore } from "../store/playerStore";

function Typing() {
  return (
    <div className="flex w-fit gap-1 rounded-2xl rounded-bl-sm bg-slate-800 px-3 py-2.5" aria-label="Cyber Buddy is typing">
      {[0, 150, 300].map((delay) => (
        <span key={delay} className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" style={{ animationDelay: `${delay}ms` }} />
      ))}
    </div>
  );
}

function Bubble({ m }) {
  const mine = m.role === "user";
  return (
    <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3 py-2 text-sm leading-snug ${
          mine ? "rounded-br-sm bg-sky-500 text-slate-950" : m.error ? "rounded-bl-sm bg-red-500/15 text-red-200" : "rounded-bl-sm bg-slate-800 text-slate-100"
        }`}
      >
        {m.text}
        {!mine && !m.error && !m.ai && <span className="mt-1 block text-[10px] text-slate-400">Saved tip (AI unavailable)</span>}
      </div>
    </div>
  );
}

export default function BuddyApp() {
  const messages = useBuddyStore((s) => s.messages);
  const pending = useBuddyStore((s) => s.pending);
  const ask = useBuddyStore((s) => s.ask);
  const [text, setText] = useState("");
  const end = useRef(null);

  // Follow the conversation; an empty chat stays at the top so the
  // greeting and every suggested question are in view.
  useEffect(() => {
    if (messages.length || pending) end.current?.scrollIntoView?.({ block: "end" });
  }, [messages.length, pending]);

  const send = (question) => {
    if (!question.trim() || pending) return;
    setText("");
    ask(question, usePlayerStore.getState().location);
  };

  return (
    <div className="flex h-full flex-col">
      <p className="mb-2 rounded-lg bg-slate-800/70 px-2.5 py-1.5 text-[11px] leading-snug text-slate-400 [@media(max-height:480px)]:mb-1 [@media(max-height:480px)]:truncate [@media(max-height:480px)]:py-0.5">
        <span className="[@media(max-height:480px)]:hidden">🤖 Answers are AI-generated and can be wrong. Never share real passwords, OTPs or card numbers, here or anywhere.</span>
        <span className="hidden [@media(max-height:480px)]:inline">🤖 AI can be wrong · never share OTPs</span>
      </p>

      <div className="flex-1 space-y-2 overflow-y-auto pb-2" aria-live="polite">
        {messages.length === 0 && (
          <div className="space-y-2 [@media(max-height:480px)]:grid [@media(max-height:480px)]:grid-cols-2 [@media(max-height:480px)]:gap-1.5 [@media(max-height:480px)]:space-y-0">
            <p className="text-sm text-slate-300 [@media(max-height:480px)]:hidden">Hi! I'm Cyber Buddy. Ask me anything about staying safe online.</p>
            {SUGGESTED.map((q) => (
              <button
                key={q}
                onClick={() => send(q)}
                className="block w-full rounded-xl border border-slate-700 px-3 py-2 text-left text-sm text-sky-300 hover:bg-slate-800 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-xs [@media(max-height:480px)]:leading-snug"
              >
                {q}
              </button>
            ))}
          </div>
        )}
        {messages.map((m) => (
          <Bubble key={m.id} m={m} />
        ))}
        {pending && <Typing />}
        <div ref={end} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
        className="flex gap-2 border-t border-slate-800 pt-2"
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={MAX_QUESTION}
          placeholder="Ask Cyber Buddy…"
          aria-label="Question for Cyber Buddy"
          className="min-w-0 flex-1 rounded-full bg-slate-800 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
        />
        <button
          type="submit"
          disabled={pending || !text.trim()}
          className="rounded-full bg-sky-500 px-3 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-40"
        >
          Send
        </button>
      </form>
    </div>
  );
}
