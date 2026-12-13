// ============================================================
// AdminScenarios.jsx — AI scenario bank review and publishing
// FR-05 generation, FR-11 authoring and publish control
// ============================================================

import { useCallback, useEffect, useState } from "react";
import {
  Check,
  FileText,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  createAdminScenario,
  deleteAdminScenario,
  fetchAdminScenarios,
  generateAdminScenarios,
  updateAdminScenario,
  updateAdminScenarioStatus,
} from "../../services/apiService";

const MODULES = [
  { value: "banking", label: "Banking" },
  { value: "corporate", label: "Corporate" },
  { value: "healthcare", label: "Healthcare" },
  { value: "general", label: "General" },
];

const ATTACK_TYPES = [
  { value: "phishing", label: "Phishing" },
  { value: "ransomware", label: "Ransomware" },
  { value: "socialEngineering", label: "Social engineering" },
  { value: "insider", label: "Insider threat" },
  { value: "scam", label: "Scam" },
];

const STATUS_STYLES = {
  draft: "bg-yellow-500/10 text-yellow-400 border-yellow-500/30",
  published: "bg-green-500/10 text-green-400 border-green-500/30",
  rejected: "bg-red-500/10 text-red-400 border-red-500/30",
};

const labelFor = (items, value) => items.find((item) => item.value === value)?.label || value;

const emptyForm = () => ({
  title: "",
  description: "",
  module: "banking",
  attackType: "phishing",
  difficulty: 2,
  choices: [
    { id: "verify", text: "" },
    { id: "ignore", text: "" },
  ],
  correctOptionId: "verify",
  explanation: "",
  clues: "",
});

const formFromScenario = (scenario) => ({
  title: scenario.title || "",
  description: scenario.description || "",
  module: scenario.module || "banking",
  attackType: scenario.attackType || "phishing",
  difficulty: scenario.difficulty || 2,
  choices: (scenario.content?.choices || []).map((choice) => ({ ...choice })),
  correctOptionId: scenario.content?.correctOptionId || "",
  explanation: scenario.content?.explanation || "",
  clues: (scenario.content?.clues || []).join("\n"),
});

const payloadFromForm = (form) => ({
  title: form.title,
  description: form.description,
  module: form.module,
  attackType: form.attackType,
  difficulty: Number(form.difficulty),
  choices: form.choices.map((choice) => ({
    id: choice.id.trim(),
    text: choice.text.trim(),
  })),
  correctOptionId: form.correctOptionId,
  explanation: form.explanation,
  clues: form.clues
    .split("\n")
    .map((clue) => clue.trim())
    .filter(Boolean),
});

const Field = ({ label, children }) => (
  <label className="block">
    <span className="block text-[#8B949E] text-xs font-medium mb-1.5">{label}</span>
    {children}
  </label>
);

const inputClass =
  "w-full bg-[#0D1117] border border-[#30363D] rounded-lg px-3 py-2 text-sm " +
  "text-[#E6EDF3] placeholder:text-[#8B949E] focus:outline-none focus:border-cyan-500/60";

export default function AdminScenarios() {
  const [scenarios, setScenarios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState("all");
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(null); // null | { id?: string, form }
  const [form, setForm] = useState(emptyForm);

  const [generation, setGeneration] = useState({
    module: "banking",
    attackType: "phishing",
    difficulty: 2,
    count: 1,
    notes: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchAdminScenarios();
      setScenarios(data.scenarios || []);
    } catch (err) {
      setError(err.message || "Could not load scenarios.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleGenerate = async (event) => {
    event.preventDefault();
    setGenerating(true);
    setError("");
    setNotice("");
    try {
      const result = await generateAdminScenarios({
        ...generation,
        difficulty: Number(generation.difficulty),
        count: Number(generation.count),
      });
      setNotice(
        `Created ${result.scenarios.length} draft${result.scenarios.length === 1 ? "" : "s"} ` +
          (result.fallback
            ? "using the offline fallback — review carefully."
            : `with ${result.model}.`)
      );
      await load();
    } catch (err) {
      setError(err.message || "Scenario generation failed.");
    } finally {
      setGenerating(false);
    }
  };

  const handleStatus = async (scenario, status) => {
    setError("");
    setNotice("");
    try {
      await updateAdminScenarioStatus(scenario.id, status);
      setNotice(`Scenario ${status}.`);
      await load();
    } catch (err) {
      setError(err.message || "Could not update the scenario.");
    }
  };

  const handleDelete = async (scenario) => {
    if (!window.confirm(`Delete "${scenario.title}"? This cannot be undone.`)) return;
    setError("");
    try {
      await deleteAdminScenario(scenario.id);
      setNotice("Scenario deleted.");
      await load();
    } catch (err) {
      setError(err.message || "Could not delete the scenario.");
    }
  };

  const openCreate = () => {
    setForm(emptyForm());
    setEditing({ id: null });
  };

  const openEdit = (scenario) => {
    setForm(formFromScenario(scenario));
    setEditing({ id: scenario.id });
  };

  const updateForm = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const updateChoice = (index, value) => {
    setForm((current) => ({
      ...current,
      choices: current.choices.map((choice, choiceIndex) =>
        choiceIndex === index ? { ...choice, text: value } : choice
      ),
    }));
  };

  const addChoice = () => {
    setForm((current) => {
      if (current.choices.length >= 6) return current;
      const ids = new Set(current.choices.map((choice) => choice.id));
      let n = current.choices.length + 1;
      while (ids.has(`choice${n}`)) n += 1;
      return {
        ...current,
        choices: [...current.choices, { id: `choice${n}`, text: "" }],
      };
    });
  };

  const removeChoice = (index) => {
    setForm((current) => {
      if (current.choices.length <= 2) return current;
      const choices = current.choices.filter((_, choiceIndex) => choiceIndex !== index);
      return {
        ...current,
        choices,
        correctOptionId: choices.some((choice) => choice.id === current.correctOptionId)
          ? current.correctOptionId
          : choices[0].id,
      };
    });
  };

  const handleSave = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const payload = payloadFromForm(form);
      if (editing.id) {
        await updateAdminScenario(editing.id, payload);
        setNotice("Scenario updated. Publish it when the content is ready.");
      } else {
        await createAdminScenario(payload);
        setNotice("Draft saved. Review and publish it when ready.");
      }
      setEditing(null);
      await load();
    } catch (err) {
      setError(err.message || "Could not save the scenario.");
    } finally {
      setSaving(false);
    }
  };

  const filtered =
    filter === "all" ? scenarios : scenarios.filter((scenario) => scenario.status === filter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Scenario Bank</h1>
          <p className="text-[#8B949E] text-sm mt-0.5">
            Generate, review, edit, and publish AI-assisted training scenarios.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={load}
            className="flex items-center gap-2 px-3 py-2 rounded-lg border border-[#30363D]
                       text-[#8B949E] text-sm hover:text-white transition-colors"
          >
            <RefreshCw size={14} /> Refresh
          </button>
          <button
            onClick={openCreate}
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-cyan-500
                       hover:bg-cyan-400 text-black text-sm font-semibold transition-colors"
          >
            <Plus size={15} /> New scenario
          </button>
        </div>
      </div>

      {notice && (
        <div className="bg-green-500/10 border border-green-500/30 rounded-xl px-4 py-3
                        text-green-400 text-sm">
          {notice}
        </div>
      )}
      {error && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-3
                        text-red-400 text-sm">
          {error}
        </div>
      )}

      <form
        onSubmit={handleGenerate}
        className="bg-[#161B22] border border-[#30363D] rounded-xl p-5"
      >
        <div className="flex items-center gap-2 mb-4">
          <Sparkles size={18} className="text-cyan-400" />
          <div>
            <h2 className="text-white font-semibold text-sm">Generate AI drafts</h2>
            <p className="text-[#8B949E] text-xs mt-0.5">
              Drafts are saved with status Draft and are invisible to players until published.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <Field label="Module">
            <select
              value={generation.module}
              onChange={(event) =>
                setGeneration((current) => ({ ...current, module: event.target.value }))
              }
              className={inputClass}
            >
              {MODULES.map((module) => (
                <option key={module.value} value={module.value}>
                  {module.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Attack type">
            <select
              value={generation.attackType}
              onChange={(event) =>
                setGeneration((current) => ({ ...current, attackType: event.target.value }))
              }
              className={inputClass}
            >
              {ATTACK_TYPES.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Difficulty">
            <select
              value={generation.difficulty}
              onChange={(event) =>
                setGeneration((current) => ({ ...current, difficulty: event.target.value }))
              }
              className={inputClass}
            >
              {[1, 2, 3, 4, 5].map((level) => (
                <option key={level} value={level}>
                  Level {level}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Drafts">
            <select
              value={generation.count}
              onChange={(event) =>
                setGeneration((current) => ({ ...current, count: event.target.value }))
              }
              className={inputClass}
            >
              {[1, 2, 3].map((count) => (
                <option key={count} value={count}>
                  {count}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="mt-3">
          <Field label="Author notes (optional)">
            <input
              value={generation.notes}
              onChange={(event) =>
                setGeneration((current) => ({ ...current, notes: event.target.value }))
              }
              maxLength={500}
              placeholder="e.g. focus on invoice fraud for a small finance team"
              className={inputClass}
            />
          </Field>
        </div>

        <button
          type="submit"
          disabled={generating}
          className="mt-4 flex items-center gap-2 bg-cyan-500 hover:bg-cyan-400
                     disabled:opacity-60 text-black font-semibold px-4 py-2.5
                     rounded-lg text-sm transition-colors"
        >
          {generating ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
          {generating ? "Generating…" : "Generate drafts"}
        </button>
      </form>

      <div className="flex items-center gap-2 flex-wrap">
        {["all", "draft", "published", "rejected"].map((status) => (
          <button
            key={status}
            onClick={() => setFilter(status)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium capitalize transition-colors ${
              filter === status
                ? "bg-cyan-500 text-black"
                : "bg-[#161B22] border border-[#30363D] text-[#8B949E] hover:text-white"
            }`}
          >
            {status}
          </button>
        ))}
        <span className="text-[#8B949E] text-xs ml-auto">
          {filtered.length} scenario{filtered.length === 1 ? "" : "s"}
        </span>
      </div>

      <div className="bg-[#161B22] border border-[#30363D] rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-10 text-center">
            <Loader2 className="text-cyan-400 animate-spin mx-auto mb-2" size={20} />
            <p className="text-[#8B949E] text-sm">Loading scenarios…</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center">
            <FileText className="text-[#8B949E] mx-auto mb-2" size={24} />
            <p className="text-[#8B949E] text-sm">No scenarios in this view.</p>
          </div>
        ) : (
          <div className="divide-y divide-[#30363D]">
            {filtered.map((scenario) => (
              <div key={scenario.id} className="p-4 sm:p-5 hover:bg-[#0D1117]/60 transition-colors">
                <div className="flex flex-col lg:flex-row lg:items-start gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-white font-semibold text-sm">{scenario.title}</h3>
                      <span
                        className={`px-2 py-0.5 rounded-full border text-xs capitalize ${
                          STATUS_STYLES[scenario.status] || STATUS_STYLES.draft
                        }`}
                      >
                        {scenario.status}
                      </span>
                      {scenario.source === "ai" && (
                        <span className="px-2 py-0.5 rounded-full bg-cyan-500/10
                                         text-cyan-400 border border-cyan-500/30 text-xs">
                          AI
                        </span>
                      )}
                      {scenario.fallback && (
                        <span className="px-2 py-0.5 rounded-full bg-yellow-500/10
                                         text-yellow-400 border border-yellow-500/30 text-xs">
                          Offline fallback
                        </span>
                      )}
                    </div>
                    <p className="text-[#8B949E] text-xs mt-1 line-clamp-2">
                      {scenario.description}
                    </p>
                    <div className="flex items-center gap-3 mt-2 text-[#8B949E] text-xs flex-wrap">
                      <span>{labelFor(MODULES, scenario.module)}</span>
                      <span>·</span>
                      <span>{labelFor(ATTACK_TYPES, scenario.attackType)}</span>
                      <span>·</span>
                      <span>Difficulty {scenario.difficulty}</span>
                      <span>·</span>
                      <span>{scenario.content?.choices?.length || 0} choices</span>
                      {scenario.aiModel && <span>· {scenario.aiModel}</span>}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap lg:justify-end">
                    <button
                      onClick={() => openEdit(scenario)}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg
                                 border border-[#30363D] text-[#8B949E] text-xs
                                 hover:text-white transition-colors"
                    >
                      <Pencil size={13} /> Edit
                    </button>
                    {scenario.status !== "published" ? (
                      <button
                        onClick={() => handleStatus(scenario, "published")}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg
                                   bg-green-500/10 border border-green-500/30 text-green-400
                                   text-xs hover:bg-green-500/20 transition-colors"
                      >
                        <Check size={13} /> Publish
                      </button>
                    ) : (
                      <button
                        onClick={() => handleStatus(scenario, "rejected")}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg
                                   bg-yellow-500/10 border border-yellow-500/30 text-yellow-400
                                   text-xs hover:bg-yellow-500/20 transition-colors"
                      >
                        <X size={13} /> Unpublish
                      </button>
                    )}
                    <button
                      onClick={() => handleDelete(scenario)}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg
                                 border border-red-500/30 text-red-400 text-xs
                                 hover:bg-red-500/10 transition-colors"
                    >
                      <Trash2 size={13} /> Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-black/70 overflow-y-auto p-4 sm:p-8">
          <form
            onSubmit={handleSave}
            className="max-w-3xl mx-auto bg-[#161B22] border border-[#30363D]
                       rounded-2xl p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-white font-bold text-lg">
                  {editing.id ? "Edit scenario" : "New scenario"}
                </h2>
                <p className="text-[#8B949E] text-xs mt-0.5">
                  Answer-key fields are stored server-side and never sent to players.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="text-[#8B949E] hover:text-white"
                aria-label="Close editor"
              >
                <X size={20} />
              </button>
            </div>

            <Field label="Title">
              <input
                value={form.title}
                onChange={(event) => updateForm("title", event.target.value)}
                maxLength={150}
                className={inputClass}
              />
            </Field>

            <Field label="Description / narrative">
              <textarea
                value={form.description}
                onChange={(event) => updateForm("description", event.target.value)}
                rows={4}
                maxLength={2000}
                className={inputClass}
              />
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field label="Module">
                <select
                  value={form.module}
                  onChange={(event) => updateForm("module", event.target.value)}
                  className={inputClass}
                >
                  {MODULES.map((module) => (
                    <option key={module.value} value={module.value}>
                      {module.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Attack type">
                <select
                  value={form.attackType}
                  onChange={(event) => updateForm("attackType", event.target.value)}
                  className={inputClass}
                >
                  {ATTACK_TYPES.map((type) => (
                    <option key={type.value} value={type.value}>
                      {type.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Difficulty">
                <select
                  value={form.difficulty}
                  onChange={(event) => updateForm("difficulty", event.target.value)}
                  className={inputClass}
                >
                  {[1, 2, 3, 4, 5].map((level) => (
                    <option key={level} value={level}>
                      Level {level}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[#8B949E] text-xs font-medium">
                  Choices (select the safe action)
                </span>
                <button
                  type="button"
                  onClick={addChoice}
                  disabled={form.choices.length >= 6}
                  className="text-cyan-400 text-xs hover:text-cyan-300 disabled:opacity-40"
                >
                  + Add choice
                </button>
              </div>
              <div className="space-y-2">
                {form.choices.map((choice, index) => (
                  <div key={`${choice.id}-${index}`} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="correctOptionId"
                      checked={form.correctOptionId === choice.id}
                      onChange={() => updateForm("correctOptionId", choice.id)}
                      aria-label={`Mark choice ${index + 1} correct`}
                      className="accent-cyan-500"
                    />
                    <span className="text-[#8B949E] text-xs w-14 shrink-0">{choice.id}</span>
                    <input
                      value={choice.text}
                      onChange={(event) => updateChoice(index, event.target.value)}
                      maxLength={300}
                      placeholder="Action the player can choose"
                      className={inputClass}
                    />
                    <button
                      type="button"
                      onClick={() => removeChoice(index)}
                      disabled={form.choices.length <= 2}
                      className="text-[#8B949E] hover:text-red-400 disabled:opacity-30"
                      aria-label="Remove choice"
                    >
                      <X size={16} />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <Field label="Explanation (shown after a player answers)">
              <textarea
                value={form.explanation}
                onChange={(event) => updateForm("explanation", event.target.value)}
                rows={3}
                maxLength={1200}
                className={inputClass}
              />
            </Field>

            <Field label="Clues (one per line)">
              <textarea
                value={form.clues}
                onChange={(event) => updateForm("clues", event.target.value)}
                rows={4}
                className={inputClass}
              />
            </Field>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2.5 rounded-lg border border-[#30363D]
                           text-[#8B949E] text-sm hover:text-white transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-cyan-500
                           hover:bg-cyan-400 disabled:opacity-60 text-black text-sm
                           font-semibold transition-colors"
              >
                {saving && <Loader2 size={15} className="animate-spin" />}
                {editing.id ? "Save changes" : "Save draft"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
