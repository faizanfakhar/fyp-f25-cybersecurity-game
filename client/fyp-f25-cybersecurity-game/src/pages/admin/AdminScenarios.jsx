// ============================================================
// AdminScenarios.jsx — AI variant pool review (Phase 8, docs/AI.md)
//
// Generate AI drafts for a CyberCity scenario, compare each draft with
// the scenario's own content variant in an in-game preview, edit the
// slot text, then approve (the Attack Director may serve it) or reject.
// The AI only writes the {{slot}} text: answers and scoring stay in the
// scenario, so approving can't change what the right response is.
// ============================================================

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Loader2, Pencil, RefreshCw, Sparkles, X } from "lucide-react";
import {
  approvePoolVariant,
  editPoolVariant,
  fetchPool,
  fetchPoolScenarios,
  generatePoolVariants,
  rejectPoolVariant,
} from "../../services/apiService";
import { Artefact } from "../../game/ui/encounter/common";
import { Screen } from "../../game/ui/encounter/DecisionPanel";
import { changedSlots, isLogLine, previewBlocks, slotLabel } from "./poolPreview";

const LOCATION_NAMES = {
  home: "Home",
  street: "The Street",
  mail: "Mail Centre",
  bank: "SecureBank",
  office: "Nexus Corp",
  hospital: "City Hospital",
  plant: "Power Plant",
};

const STATUS_STYLE = {
  draft: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  approved: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  rejected: "bg-red-500/15 text-red-300 border-red-500/30",
};

const inputClass =
  "w-full bg-[#0D1117] border border-[#30363D] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500";

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="block text-[#8B949E] text-xs mb-1">{label}</span>
      {children}
    </label>
  );
}

// ── In-game preview ──────────────────────────────────────────

function Block({ block }) {
  switch (block.kind) {
    case "notification":
      return (
        <div className="rounded-xl bg-slate-800 p-3 ring-1 ring-slate-700">
          <div className="text-[11px] uppercase tracking-wide text-slate-400">{block.app} notification</div>
          <div className="text-xs font-semibold text-sky-300">{block.title}</div>
          <p className="text-sm text-slate-100">{block.text}</p>
        </div>
      );
    case "story":
      return <p className="text-sm text-slate-300">{block.text}</p>;
    case "prompt":
      return <p className="text-sm font-medium text-slate-100">{block.text}</p>;
    case "dialogue":
      return (
        <div className="rounded-xl bg-slate-800 p-3">
          <div className="text-xs font-semibold text-sky-300">{block.title}</div>
          <p className="text-sm text-slate-100">“{block.text}”</p>
        </div>
      );
    case "segments":
      return (
        <div className="rounded-xl bg-slate-800 p-3">
          <div className="mb-1 text-[11px] uppercase tracking-wide text-slate-400">{block.title}</div>
          {block.items.map((line, i) => (
            <p key={i} className={`text-sm text-slate-100 ${block.mono ? "font-mono text-xs" : ""}`}>
              {line}
            </p>
          ))}
        </div>
      );
    case "list":
      return (
        <div>
          <div className="text-xs text-slate-400">{block.title}</div>
          <ul className="mt-1 space-y-1">
            {block.items.map((item, i) => (
              <li key={i} className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-sm text-slate-100">
                {item}
              </li>
            ))}
          </ul>
        </div>
      );
    default:
      return <p className="text-xs text-slate-500">{block.text}</p>;
  }
}

function GamePreview({ title, preview }) {
  if (!preview) return <p className="text-sm text-red-400">No preview: the scenario no longer exists.</p>;
  return (
    <div className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-900 p-3 text-slate-100">
      <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-amber-400">{title}</div>
      <div className="space-y-2.5">
        <Artefact artefact={preview.defence?.artefact} />
        <Screen screen={preview.defence?.screen} />
        {previewBlocks(preview).map((block, i) => (
          <Block key={i} block={block} />
        ))}
      </div>
    </div>
  );
}

// ── One pool entry ───────────────────────────────────────────

function SlotEditor({ vars, original, onChange }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {Object.entries(vars).map(([name, value]) => {
        const changed = value !== original?.[name];
        return (
          <Field key={name} label={`${slotLabel(name)}${changed ? " · changed" : ""}`}>
            <textarea
              value={value}
              maxLength={200}
              rows={isLogLine(value) || value.length > 60 ? 2 : 1}
              onChange={(e) => onChange({ ...vars, [name]: e.target.value })}
              className={`${inputClass} ${isLogLine(value) ? "font-mono text-xs" : ""}`}
            />
          </Field>
        );
      })}
    </div>
  );
}

function PoolCard({ entry, onChanged }) {
  const [editing, setEditing] = useState(false);
  const [vars, setVars] = useState(entry.vars);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const changed = changedSlots(entry.vars, entry.original?.vars);

  const act = async (kind, fn) => {
    setBusy(kind);
    setError("");
    try {
      const { entry: next } = await fn();
      setEditing(false);
      setRejecting(false);
      onChanged(next);
    } catch (e) {
      const details = Array.isArray(e.details) ? e.details.map((d) => (typeof d === "string" ? d : d.message)) : [];
      setError([e.message, ...details].join(" "));
    } finally {
      setBusy("");
    }
  };

  return (
    <article className="rounded-xl border border-[#30363D] bg-[#161B22] p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-white">
            #{entry.scenarioNumber} {entry.scenarioTitle}
          </h3>
          <p className="mt-0.5 text-xs text-[#8B949E]">
            {LOCATION_NAMES[entry.location] ?? entry.location} · {entry.attackType} · {entry.provider} / {entry.model} ·{" "}
            {entry.promptVersion} · {entry.createdAt ? new Date(entry.createdAt).toLocaleString() : ""}
            {entry.edited ? " · edited" : ""}
          </p>
        </div>
        <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${STATUS_STYLE[entry.status]}`}>
          {entry.status}
        </span>
      </header>

      {entry.rejectReason && <p className="mt-2 text-xs text-red-300">Rejected: {entry.rejectReason}</p>}
      {entry.issues?.length > 0 && (
        <ul className="mt-2 list-disc pl-5 text-xs text-red-300">
          {entry.issues.map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ul>
      )}

      {editing ? (
        <div className="mt-4">
          <SlotEditor vars={vars} original={entry.original?.vars} onChange={setVars} />
        </div>
      ) : (
        <p className="mt-3 text-xs text-[#8B949E]">
          Changed from the content variant: {changed.length ? changed.map(slotLabel).join(", ") : "nothing"}
        </p>
      )}

      <div className="mt-4 flex flex-col gap-3 lg:flex-row">
        <GamePreview title="Content variant (for comparison)" preview={entry.original?.preview} />
        <GamePreview title={`AI ${entry.status} (as players would see it)`} preview={entry.preview} />
      </div>

      {error && <p className="mt-3 text-sm text-red-400" role="alert">{error}</p>}

      {rejecting && (
        <div className="mt-3">
          <Field label="Reason (optional, kept in the audit log)">
            <input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} className={inputClass} />
          </Field>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {editing ? (
          <>
            <button
              onClick={() => act("save", () => editPoolVariant(entry.id, vars))}
              disabled={Boolean(busy)}
              className="flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-2 text-sm font-semibold text-black hover:bg-cyan-400 disabled:opacity-60"
            >
              {busy === "save" ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Save
            </button>
            <button
              onClick={() => { setEditing(false); setVars(entry.vars); }}
              className="rounded-lg border border-[#30363D] px-3 py-2 text-sm text-[#8B949E] hover:text-white"
            >
              Cancel
            </button>
          </>
        ) : rejecting ? (
          <>
            <button
              onClick={() => act("reject", () => rejectPoolVariant(entry.id, reason.trim()))}
              disabled={Boolean(busy)}
              className="flex items-center gap-1.5 rounded-lg bg-red-500 px-3 py-2 text-sm font-semibold text-white hover:bg-red-400 disabled:opacity-60"
            >
              {busy === "reject" ? <Loader2 size={14} className="animate-spin" /> : <X size={14} />} Confirm reject
            </button>
            <button onClick={() => setRejecting(false)} className="rounded-lg border border-[#30363D] px-3 py-2 text-sm text-[#8B949E] hover:text-white">
              Cancel
            </button>
          </>
        ) : (
          <>
            {entry.status !== "approved" && (
              <button
                onClick={() => act("approve", () => approvePoolVariant(entry.id))}
                disabled={Boolean(busy) || entry.issues?.length > 0}
                className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-sm font-semibold text-black hover:bg-emerald-400 disabled:opacity-60"
              >
                {busy === "approve" ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Approve
              </button>
            )}
            <button
              onClick={() => { setVars(entry.vars); setEditing(true); }}
              className="flex items-center gap-1.5 rounded-lg border border-[#30363D] px-3 py-2 text-sm text-white hover:border-cyan-500"
            >
              <Pencil size={14} /> Edit
            </button>
            {entry.status !== "rejected" && (
              <button
                onClick={() => setRejecting(true)}
                className="flex items-center gap-1.5 rounded-lg border border-red-500/40 px-3 py-2 text-sm text-red-300 hover:bg-red-500/10"
              >
                <X size={14} /> Reject
              </button>
            )}
          </>
        )}
      </div>
      {entry.status === "approved" && !editing && (
        <p className="mt-2 text-xs text-[#8B949E]">Editing an approved variant sends it back to draft until approved again.</p>
      )}
    </article>
  );
}

// ── Page ─────────────────────────────────────────────────────

export default function AdminScenarios() {
  const [scenarios, setScenarios] = useState([]);
  const [entries, setEntries] = useState([]);
  const [filter, setFilter] = useState("draft");
  const [scenarioFilter, setScenarioFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ scenarioId: "", count: 3, difficulty: "", notes: "" });
  const [generating, setGenerating] = useState(false);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [s, p] = await Promise.all([
        fetchPoolScenarios(),
        fetchPool({ status: filter === "all" ? "" : filter, scenarioId: scenarioFilter }),
      ]);
      setScenarios(s.scenarios);
      setEntries(p.entries);
      setForm((f) => (f.scenarioId || !s.scenarios.length ? f : { ...f, scenarioId: s.scenarios[0].id }));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [filter, scenarioFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const selected = useMemo(() => scenarios.find((s) => s.id === form.scenarioId), [scenarios, form.scenarioId]);

  const generate = async (e) => {
    e.preventDefault();
    setGenerating(true);
    setError("");
    setNotice("");
    try {
      const out = await generatePoolVariants({
        scenarioId: form.scenarioId,
        count: Number(form.count),
        ...(form.difficulty ? { difficulty: Number(form.difficulty) } : {}),
        ...(form.notes.trim() ? { notes: form.notes.trim() } : {}),
      });
      if (out.fallback) {
        setError(`No drafts: ${out.error || "the AI provider is unavailable."} The game keeps using its content variants.`);
      } else {
        setNotice(
          `${out.drafts.length} draft${out.drafts.length === 1 ? "" : "s"} saved` +
            (out.dropped.length ? `, ${out.dropped.length} dropped by the checks` : "") +
            ` (${out.provider} / ${out.model}, ${out.promptVersion}).`
        );
      }
      setFilter("draft");
      setScenarioFilter(form.scenarioId);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setGenerating(false);
    }
  };

  const replace = (next) => {
    setEntries((list) =>
      list
        .map((x) => (x.id === next.id ? next : x))
        .filter((x) => filter === "all" || x.status === filter)
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white">Scenario variants</h1>
          <p className="mt-1 max-w-2xl text-sm text-[#8B949E]">
            AI writes new text for a scenario's slots (names, messages, links). The answers and scoring stay as authored, and
            nothing reaches players until you approve it.
          </p>
        </div>
        <button
          onClick={load}
          className="flex items-center gap-1.5 rounded-lg border border-[#30363D] px-3 py-2 text-sm text-[#8B949E] hover:text-white"
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      </div>

      {error && <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">{error}</div>}
      {notice && <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">{notice}</div>}

      <form onSubmit={generate} className="rounded-xl border border-[#30363D] bg-[#161B22] p-5">
        <div className="mb-4 flex items-center gap-2">
          <Sparkles size={18} className="text-cyan-400" />
          <h2 className="text-sm font-semibold text-white">Generate drafts</h2>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <Field label="Scenario">
              <select value={form.scenarioId} onChange={(e) => setForm({ ...form, scenarioId: e.target.value })} className={inputClass}>
                {scenarios.map((s) => (
                  <option key={s.id} value={s.id}>
                    #{s.number} {s.title} ({LOCATION_NAMES[s.location]}) · {s.pool.approved} approved
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Difficulty">
            <select value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value })} className={inputClass}>
              <option value="">As authored</option>
              <option value="1">1 · obvious</option>
              <option value="2">2 · plausible</option>
              <option value="3">3 · convincing</option>
            </select>
          </Field>
          <Field label="Drafts">
            <select value={form.count} onChange={(e) => setForm({ ...form, count: e.target.value })} className={inputClass}>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {selected && (
          <p className="mt-2 text-xs text-[#8B949E]">
            Slots: {selected.slots.map(slotLabel).join(", ")} · {selected.contentVariants} content variants · pool: {selected.pool.draft} draft,{" "}
            {selected.pool.approved} approved, {selected.pool.rejected} rejected
          </p>
        )}
        <div className="mt-3">
          <Field label="Notes for the writer (optional)">
            <input
              value={form.notes}
              maxLength={500}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="e.g. set it during Eid shopping, use a courier name"
              className={inputClass}
            />
          </Field>
        </div>
        <button
          type="submit"
          disabled={generating || !form.scenarioId}
          className="mt-4 flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-black hover:bg-cyan-400 disabled:opacity-60"
        >
          {generating ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
          {generating ? "Generating… (can take up to a minute)" : "Generate drafts"}
        </button>
      </form>

      <div className="flex flex-wrap items-center gap-2">
        {["draft", "approved", "rejected", "all"].map((status) => (
          <button
            key={status}
            onClick={() => setFilter(status)}
            className={`rounded-full px-3 py-1.5 text-xs font-medium capitalize ${
              filter === status ? "bg-cyan-500 text-black" : "border border-[#30363D] bg-[#161B22] text-[#8B949E] hover:text-white"
            }`}
          >
            {status}
          </button>
        ))}
        <select
          value={scenarioFilter}
          onChange={(e) => setScenarioFilter(e.target.value)}
          className="ml-auto rounded-lg border border-[#30363D] bg-[#0D1117] px-2 py-1.5 text-xs text-white"
          aria-label="Filter by scenario"
        >
          <option value="">All scenarios</option>
          {scenarios.map((s) => (
            <option key={s.id} value={s.id}>
              #{s.number} {s.title}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="flex justify-center py-10">
          <Loader2 className="animate-spin text-cyan-400" />
        </div>
      ) : entries.length === 0 ? (
        <p className="py-10 text-center text-sm text-[#8B949E]">No {filter === "all" ? "" : filter} variants here yet.</p>
      ) : (
        <div className="space-y-4">
          {entries.map((entry) => (
            <PoolCard key={`${entry.id}-${entry.status}-${entry.edited}`} entry={entry} onChanged={replace} />
          ))}
        </div>
      )}
    </div>
  );
}
