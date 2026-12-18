// ============================================================
// common.jsx — pieces shared by the encounter overlays.
// ============================================================

import { useEncounterStore } from "../../store/encounterStore";
import { CardCaptions } from "../Captions";

/** Modal card in the middle of the screen. */
export function Card({ children, wide = false, label }) {
  return (
    <div className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-slate-950/60 p-4">
      <div
        role="dialog"
        aria-label={label}
        className={`max-h-[90vh] w-full overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-5 text-slate-100 shadow-2xl ${wide ? "max-w-2xl" : "max-w-lg"}`}
      >
        <CardCaptions />
        {children}
      </div>
    </div>
  );
}

/** Title, story line and the Cyber Sense hint at the top of a defence UI. */
export function Header({ active }) {
  return (
    <header className="mb-4">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">⚠ Attack in progress</p>
      <h2 className="mt-0.5 text-lg font-bold">{active.title}</h2>
      {active.story && <p className="mt-1 text-sm text-slate-300">{active.story}</p>}
      {active.cyberSense && active.hint && (
        <p className="mt-3 flex gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-200 ring-1 ring-amber-500/30">
          <span aria-hidden>🛡️</span>
          <span>
            <strong>Cyber Sense:</strong> {active.hint}
          </span>
        </p>
      )}
    </header>
  );
}

export function ErrorLine() {
  const error = useEncounterStore((s) => s.error);
  if (!error) return null;
  return <p className="mt-3 text-sm text-red-400" role="alert">{error}</p>;
}

export function PrimaryButton({ children, disabled, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="mt-4 w-full rounded-lg bg-sky-500 py-2.5 font-semibold text-slate-950 hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  );
}

/** An SMS / email / pop-up / web page the attack shows. */
export function Artefact({ artefact }) {
  if (!artefact) return null;
  const { kind, from, subject, url, body } = artefact;
  const icon = { sms: "💬", email: "✉️", popup: "🪟", note: "📝", web: "🌐", call: "📞", wifi: "📶", push: "🔐" }[kind] ?? "📄";
  return (
    <div className="mb-4 rounded-xl bg-slate-800 p-3.5 ring-1 ring-slate-700">
      <div className="flex items-center gap-2 text-xs text-slate-400">
        <span aria-hidden>{icon}</span>
        {from && <span className="font-semibold text-sky-300">{from}</span>}
      </div>
      {subject && <div className="mt-1 text-sm font-semibold">{subject}</div>}
      {url && <div className="mt-1 break-all font-mono text-xs text-slate-300">{url}</div>}
      <p className="mt-1.5 whitespace-pre-line break-words text-sm leading-relaxed text-slate-100">{body}</p>
    </div>
  );
}
