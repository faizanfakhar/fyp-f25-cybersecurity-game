// ============================================================
// AIChatWidget.jsx — Contextual AI assistant (FR-09)
// Provides educational hints without revealing the mission answer.
// ============================================================

import { useEffect, useRef, useState } from "react";
import { Loader2, MessageCircle, Send, Shield, X } from "lucide-react";
import { sendChatMessage } from "../services/apiService";

const WELCOME = {
  role: "assistant",
  content:
    "Hi, I'm Sentinel. Ask me about phishing clues, URLs, passwords, or how to respond to a suspicious request. I give hints, not mission answers.",
};

export default function AIChatWidget({ context = {} }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([WELCOME]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef(null);

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, open]);

  const submit = async (event) => {
    event.preventDefault();
    const message = input.trim();
    if (!message || sending) return;

    setInput("");
    setError("");
    setSending(true);

    const history = messages
      .slice(-20)
      .map(({ role, content }) => ({ role, content }));

    setMessages((current) => [...current, { role: "user", content: message }]);

    try {
      const data = await sendChatMessage(message, { history, context });
      setMessages((current) => [
        ...current,
        { role: "assistant", content: data.reply },
      ]);
    } catch (err) {
      setError(err.message || "AI Assistant is temporarily unavailable.");
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      {open && (
        <div
          className="fixed bottom-24 right-4 sm:right-6 z-50 w-[calc(100vw-2rem)] max-w-sm
                     bg-[#161B22] border border-[#30363D] rounded-2xl shadow-2xl
                     flex flex-col overflow-hidden"
          role="dialog"
          aria-label="AI security assistant"
        >
          <div className="flex items-center gap-3 px-4 py-3 bg-[#0D1117] border-b border-[#30363D]">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/30
                            flex items-center justify-center">
              <Shield size={16} className="text-cyan-400" />
            </div>
            <div className="flex-1">
              <p className="text-white text-sm font-semibold leading-none">Sentinel Assistant</p>
              <p className="text-[#8B949E] text-xs mt-1">Educational hints only</p>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="text-[#8B949E] hover:text-white transition-colors"
              aria-label="Close AI assistant"
            >
              <X size={18} />
            </button>
          </div>

          <div className="h-80 overflow-y-auto px-4 py-4 space-y-3">
            {messages.map((message, index) => (
              <div
                key={index}
                className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <p
                  className={`max-w-[85%] rounded-xl px-3 py-2 text-sm leading-relaxed
                    whitespace-pre-wrap ${
                      message.role === "user"
                        ? "bg-cyan-500 text-black rounded-br-sm"
                        : "bg-[#0D1117] border border-[#30363D] text-[#E6EDF3] rounded-bl-sm"
                    }`}
                >
                  {message.content}
                </p>
              </div>
            ))}
            {sending && (
              <div className="flex justify-start">
                <div className="bg-[#0D1117] border border-[#30363D] rounded-xl px-3 py-2">
                  <Loader2 size={16} className="text-cyan-400 animate-spin" />
                </div>
              </div>
            )}
            {error && (
              <p className="text-red-400 text-xs bg-red-500/10 border border-red-500/30
                            rounded-lg px-3 py-2">
                {error}
              </p>
            )}
            <div ref={endRef} />
          </div>

          <form onSubmit={submit} className="p-3 border-t border-[#30363D] bg-[#0D1117]">
            <div className="flex items-center gap-2">
              <input
                value={input}
                onChange={(event) => setInput(event.target.value)}
                maxLength={1000}
                placeholder="Ask for a hint..."
                aria-label="Ask the AI assistant"
                className="flex-1 bg-[#161B22] border border-[#30363D] rounded-lg
                           px-3 py-2 text-sm text-[#E6EDF3] placeholder:text-[#8B949E]
                           focus:outline-none focus:border-cyan-500/60"
              />
              <button
                type="submit"
                disabled={!input.trim() || sending}
                className="w-9 h-9 rounded-lg bg-cyan-500 text-black flex items-center
                           justify-center disabled:opacity-40 hover:bg-cyan-400 transition-colors"
                aria-label="Send message"
              >
                <Send size={16} />
              </button>
            </div>
          </form>
        </div>
      )}

      <button
        onClick={() => setOpen((value) => !value)}
        className="fixed bottom-6 right-4 sm:right-6 z-50 flex items-center gap-2
                   bg-cyan-500 hover:bg-cyan-400 text-black font-semibold
                   px-4 py-3 rounded-full shadow-2xl transition-colors"
        aria-label={open ? "Close AI assistant" : "Open AI assistant"}
      >
        {open ? <X size={18} /> : <MessageCircle size={18} />}
        <span className="text-sm">{open ? "Close" : "Need a hint?"}</span>
      </button>
    </>
  );
}
