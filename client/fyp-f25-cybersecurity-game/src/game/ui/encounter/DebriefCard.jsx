// ============================================================
// DebriefCard.jsx — after every encounter (GAME_PLAN §6): blocked
// or breached, stars, XP, meter changes, then the lesson, the red
// flags, the real-life action and what the right answers were.
// Then one short personalised tip (Phase 8): cached or AI-written on
// the server, a stored tip if the AI is unavailable.
// ============================================================

import { useEffect, useState } from "react";
import { fetchDebriefTip } from "../../../services/apiService";
import EventBus from "../../engine/EventBus";
import { EVENTS } from "../../engine/events";
import { Card, PrimaryButton } from "./common";

const rupees = (n) => `Rs ${Math.abs(Math.round(n)).toLocaleString("en-PK")}`;

function Stars({ n }) {
  return (
    <div className="flex justify-center gap-1 text-3xl" aria-label={`${n} of 3 stars`}>
      {[1, 2, 3].map((i) => (
        <span key={i} className={i <= n ? "text-amber-400" : "text-slate-700"}>
          ★
        </span>
      ))}
    </div>
  );
}

function Delta({ label, value, money }) {
  if (!value) return null;
  const good = value > 0;
  return (
    <li className={good ? "text-emerald-300" : "text-red-300"}>
      {label} {good ? "+" : "−"}
      {money ? rupees(value) : Math.abs(value)}
    </li>
  );
}

/** What the right answers were, per defence type. */
function Reveal({ reveal }) {
  if (!reveal) return null;
  const mark = (safe) => (safe ? "✅" : "❌");
  if (reveal.recovery) {
    const r = reveal.recovery;
    return (
      <>
        <p className="mb-2 rounded-lg bg-slate-800 p-2 text-xs">
          🔒 Ransomware Recovery: score {r.score} / {r.maxScore} (needed {r.passScore}).{" "}
          {r.recovered ? "You contained it, so the damage was reduced." : "It spread before you contained it."}
        </p>
        <Reveal reveal={{ ...reveal, recovery: undefined }} />
      </>
    );
  }
  if (reveal.hunt) {
    return (
      <>
        <p className="mb-1.5 text-xs text-slate-400">
          You caught {reveal.hunt.hits} warning sign{reveal.hunt.hits === 1 ? "" : "s"} with {reveal.hunt.falseAlarms} false alarm
          {reveal.hunt.falseAlarms === 1 ? "" : "s"}: score {reveal.score} / {reveal.maxScore} (needed {reveal.passScore}).
        </p>
        <ul className="space-y-1.5">
          {reveal.hunt.segments.map((g) => (
            <li key={g.id} className={`rounded-lg p-2 text-xs ${g.picked ? "bg-slate-800 ring-1 ring-slate-600" : ""}`}>
              <span className="mr-1">{g.flag ? (g.picked ? "🚩✅" : "🚩 missed") : g.picked ? "❌ false alarm" : "◯"}</span>
              <span className="font-mono">{reveal.hunt.kind === "logs" ? g.text.split("|").join(" · ") : g.text}</span>
              {g.why && <p className="mt-0.5 text-slate-400">{g.why}</p>}
            </li>
          ))}
        </ul>
      </>
    );
  }
  if (reveal.match) {
    const m = reveal.match;
    return (
      <>
        <p className="mb-1.5 text-xs text-slate-400">
          {m.right} right, {m.wrong} wrong: score {reveal.score} / {reveal.maxScore} (needed {reveal.passScore}).
        </p>
        <ul className="space-y-1.5">
          {m.flaws.map((f) => (
            <li key={f.id} className={`rounded-lg p-2 text-xs ${f.chosen ? "bg-slate-800 ring-1 ring-slate-600" : ""}`}>
              <p>
                <span className="mr-1">{f.correct ? "✅" : f.chosen ? "❌" : "◯"}</span>
                <span className="font-medium">{f.device}:</span> {f.text}
              </p>
              {!f.correct && <p className="mt-0.5 text-slate-400">Your fix: {f.chosen ?? "none"}</p>}
              <p className="mt-0.5 text-emerald-300">Fix: {f.fix}</p>
              <p className="mt-0.5 text-slate-400">{f.why}</p>
            </li>
          ))}
        </ul>
      </>
    );
  }
  if (reveal.options) {
    return (
      <ul className="space-y-1.5">
        {reveal.options.map((o) => (
          <li key={o.id} className={`rounded-lg p-2 text-xs ${o.picked ? "bg-slate-800 ring-1 ring-slate-600" : ""}`}>
            <span className="mr-1">{mark(o.safe)}</span>
            <span className="font-medium">{o.text}</span>
            {o.picked && <span className="ml-1 text-sky-300">(your choice)</span>}
            <p className="mt-0.5 text-slate-400">{o.feedback}</p>
          </li>
        ))}
      </ul>
    );
  }
  if (reveal.hotspots) {
    return (
      <>
        <p className="mb-1.5 text-xs text-slate-400">
          You found {reveal.found} of {reveal.evidenceTotal} warning signs.
        </p>
        <ul className="space-y-1.5">
          {reveal.hotspots.map((h) => (
            <li key={h.id} className="text-xs">
              <span className="mr-1">{h.evidence ? "🚩" : "◯"}</span>
              <span className="font-medium">{h.label}</span>
              {h.flagged && <span className="ml-1 text-sky-300">(flagged)</span>}
              <p className="text-slate-400">{h.note}</p>
            </li>
          ))}
        </ul>
        <Reveal reveal={{ options: reveal.decision }} />
      </>
    );
  }
  if (reveal.path) {
    return (
      <ol className="space-y-1.5">
        {reveal.path.map((p, i) => (
          <li key={i} className="text-xs">
            <p className="text-slate-400">“{p.said}”</p>
            <p>
              <span className="mr-1">{p.rating === "safe" ? "✅" : p.rating === "risky" ? "⚠️" : "❌"}</span>
              {p.answered}
            </p>
            <p className="text-slate-400">{p.feedback}</p>
          </li>
        ))}
      </ol>
    );
  }
  if (reveal.passScore !== undefined) {
    return (
      <p className="text-xs text-slate-300">
        Score {reveal.score} / {reveal.maxScore} (needed {reveal.passScore}).
      </p>
    );
  }
  return null;
}

const OUTCOME = { blocked: ["✅", "Blocked", "text-emerald-300"], breach: ["❌", "Breach", "text-red-300"], missed: ["⏱", "Not reached in time", "text-amber-300"] };

/** Final event (#28): each alert's outcome and your order against the best one. */
function FinalReveal({ final }) {
  const byId = Object.fromEntries(final.steps.map((s) => [s.id, s]));
  const label = (id) => byId[id]?.label ?? id;
  return (
    <section className="mt-4 rounded-xl bg-slate-800/60 p-3">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">The city-wide alert</h3>
      {final.late && <p className="mt-1 text-sm text-amber-300">The clock ran out before every alert was handled.</p>}
      <ul className="mt-2 space-y-1.5 text-sm">
        {final.steps.map((s) => {
          const [icon, word, tone] = OUTCOME[s.outcome] ?? OUTCOME.missed;
          return (
            <li key={s.id} className="flex gap-2">
              <span aria-hidden>{icon}</span>
              <span>
                {s.label} <span className={`text-xs ${tone}`}>({word})</span>
              </span>
            </li>
          );
        })}
      </ul>
      {final.yourOrder?.length > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
          <div>
            <p className="font-semibold text-slate-300">Your order</p>
            <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-slate-300">{final.yourOrder.map((id) => <li key={id}>{label(id)}</li>)}</ol>
          </div>
          <div>
            <p className="font-semibold text-emerald-300">Best order</p>
            <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-slate-300">{final.bestOrder.map((id) => <li key={id}>{label(id)}</li>)}</ol>
          </div>
        </div>
      )}
      <ul className="mt-3 space-y-1 text-xs text-slate-400">
        {[...final.steps].sort((a, b) => a.priority - b.priority).map((s) => (
          <li key={s.id}>
            <strong className="text-slate-300">{s.priority}. {s.label}:</strong> {s.why}
          </li>
        ))}
      </ul>
      {typeof final.priorityScore === "number" && (
        <p className="mt-2 text-xs text-slate-400">Priority score: {Math.round(final.priorityScore * 100)}%.</p>
      )}
    </section>
  );
}

/** One short tip; the debrief never waits for it and hides it on failure. */
function DebriefTip({ encounterId }) {
  const [tip, setTip] = useState(null);
  useEffect(() => {
    if (!encounterId) return undefined;
    let live = true;
    fetchDebriefTip(encounterId)
      .then((out) => live && setTip(out))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [encounterId]);
  if (!tip?.tip) return null;
  return (
    <section className="mt-4 flex gap-2 rounded-xl bg-violet-500/10 p-3 text-sm ring-1 ring-violet-500/30">
      <span aria-hidden>🤖</span>
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-violet-300">Cyber Buddy's tip</h3>
        <p className="mt-0.5">{tip.tip}</p>
        {tip.aiGenerated && <p className="mt-1 text-[10px] text-slate-400">AI-generated</p>}
      </div>
    </section>
  );
}

export default function DebriefCard({ result }) {
  const blocked = result.outcome === "blocked";
  const contained = result.outcome === "contained";
  const d = result.debrief;
  const close = () => EventBus.emit(EVENTS.ENCOUNTER_CLOSE);

  return (
    <Card label="Debrief" wide>
      <div className={`-mx-5 -mt-5 rounded-t-2xl px-5 py-4 text-center ${blocked ? "bg-emerald-500/15" : contained ? "bg-amber-500/15" : "bg-red-500/15"}`}>
        <p className={`text-xs font-semibold uppercase tracking-wider ${blocked ? "text-emerald-300" : contained ? "text-amber-300" : "text-red-300"}`}>
          {blocked ? "Attack blocked" : contained ? "Breach contained" : "Breach"}
        </p>
        <h2 className="mt-0.5 text-xl font-bold">{result.title}</h2>
        <div className="mt-2">
          <Stars n={result.stars} />
        </div>
        <ul className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm">
          {result.xp > 0 && <li className="text-sky-300">+{result.xp} XP</li>}
          {result.leveledUp && <li className="text-amber-300">Level {result.level}!</li>}
          <Delta label="Security" value={result.meterDelta.security} />
          <Delta label="Balance" value={result.meterDelta.money} money />
          <Delta label="Privacy" value={result.meterDelta.privacy} />
        </ul>
        {result.knockedOut && (
          <p className="mt-2 text-sm text-red-300">Your Security Health hit zero. You will face this attack again.</p>
        )}
        {result.upgradeNotes?.map((note) => (
          <p key={note} className="mt-1 text-xs text-emerald-300">🛡️ {note}</p>
        ))}
      </div>

      {d.reveal?.final && <FinalReveal final={d.reveal.final} />}
      <section className="mt-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Lesson</h3>
        <p className="mt-1 text-sm leading-relaxed">{d.lesson}</p>
      </section>
      <section className="mt-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Red flags</h3>
        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">
          {d.redFlags.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      </section>
      <section className="mt-4 rounded-xl bg-sky-500/10 p-3 ring-1 ring-sky-500/30">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-sky-300">In real life</h3>
        <p className="mt-1 text-sm">{d.action}</p>
      </section>
      <DebriefTip encounterId={result.encounterId} />
      <details className="mt-4 rounded-xl bg-slate-800/60 p-3">
        <summary className="cursor-pointer text-sm font-medium">What was right?</summary>
        <div className="mt-2">
          <Reveal reveal={d.reveal} />
        </div>
      </details>

      <PrimaryButton onClick={close}>{result.gameComplete ? "See the ending" : "Continue"}</PrimaryButton>
    </Card>
  );
}
