// ============================================================
// FinalAlertPanel.jsx — the final event (#28) opens here: a city-wide
// alert lists several attacks at once and the player puts them in the
// order they will handle them. The order goes to the server, which
// scores it after the event (the best order is never sent early).
// ============================================================

import { useState } from "react";
import { Card, ErrorLine, PrimaryButton } from "./common";
import { respond, useSending } from "./actions";
import { moveInOrder } from "../../systems/scenarioRuntime";

const PLACES = { home: "🏠 Home", street: "📱 Your phone", mail: "📦 Mail Centre", bank: "🏦 SecureBank", office: "🏢 Nexus Corp", hospital: "🏥 City Hospital", plant: "⚡ Power Plant" };

/** "SecureBank: a landlord changed…" → "A landlord changed…" (the place is shown above it). */
const plainLabel = (label) => {
  const rest = label.replace(/^[^:]{1,30}:\s*/, "");
  return rest.charAt(0).toUpperCase() + rest.slice(1);
};

export default function FinalAlertPanel({ active }) {
  const { prompt, alert, steps } = active.defence;
  const [order, setOrder] = useState(() => steps.map((s) => s.id));
  const sending = useSending();
  const byId = Object.fromEntries(steps.map((s) => [s.id, s]));
  const move = (id, dir) => setOrder((o) => moveInOrder(o, id, dir));

  return (
    <Card label="City-wide alert">
      <header className="mb-4">
        <p className="animate-pulse text-[11px] font-bold uppercase tracking-widest text-red-400">🚨 City-wide alert</p>
        <h2 className="mt-0.5 text-lg font-bold">{active.title}</h2>
        {active.story && <p className="mt-1 text-sm text-slate-300">{active.story}</p>}
      </header>
      <p className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-200 ring-1 ring-red-500/40">{alert}</p>
      <p className="mt-4 text-sm font-medium">{prompt}</p>
      <p className="mt-0.5 text-xs text-slate-400">Use the arrows: the top alert is handled first. The clock is already running.</p>
      <ol className="mt-3 space-y-2">
        {order.map((id, i) => (
          <li key={id} className="flex items-center gap-3 rounded-lg bg-slate-800 px-3 py-2.5 ring-1 ring-slate-700">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-500 text-xs font-bold text-slate-950">{i + 1}</span>
            <span className="flex-1 text-sm">
              <span className="block text-[11px] text-slate-400">{PLACES[byId[id].location] ?? byId[id].location}</span>
              {plainLabel(byId[id].label)}
            </span>
            <span className="flex flex-col">
              <button type="button" aria-label={`Move ${byId[id].label} up`} disabled={i === 0} onClick={() => move(id, -1)} className="px-2 text-slate-300 hover:text-white disabled:opacity-25">▲</button>
              <button type="button" aria-label={`Move ${byId[id].label} down`} disabled={i === order.length - 1} onClick={() => move(id, 1)} className="px-2 text-slate-300 hover:text-white disabled:opacity-25">▼</button>
            </span>
          </li>
        ))}
      </ol>
      <ErrorLine />
      <PrimaryButton disabled={sending} onClick={() => respond({ order })}>
        {sending ? "Sending…" : "Respond in this order"}
      </PrimaryButton>
    </Card>
  );
}
