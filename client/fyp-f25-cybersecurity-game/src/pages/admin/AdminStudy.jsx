// ============================================================
// AdminStudy.jsx — results of the pre/post awareness study for
// the Evaluation chapter. Everything is computed on the server
// (GET /api/admin/study/summary): means, medians, improvement and
// the paired t-test. The CSV export is anonymised (P001…).
// Colours: pre = blue, post = orange (colour-blind safe pair).
// ============================================================

import { useCallback, useEffect, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { Download, RefreshCw } from "lucide-react";
import { fetchStudySummary, fetchStudyCsv } from "../../services/apiService";
import { verdict } from "./studyText";

const PRE = "#338ced";
const POST = "#e76624";
const GRID = "#30363D";
const INK_2 = "#8B949E";
const tooltipStyle = {
  contentStyle: { backgroundColor: "#0D1117", border: "1px solid #30363D", borderRadius: 8, color: "#E6EDF3", fontSize: 12 },
  itemStyle: { color: "#E6EDF3" },
  labelStyle: { color: "#E6EDF3", fontWeight: 600 },
  cursor: { fill: "rgba(139,148,158,0.08)" },
};
const fmt = (v, d = 2) => (v === null || v === undefined ? "–" : Number(v).toFixed(d));

function Tile({ label, value, sub }) {
  return (
    <div className="rounded-xl border border-[#30363D] bg-[#161B22] p-4">
      <p className="text-xs text-[#8B949E]">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-white">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-[#8B949E]">{sub}</p>}
    </div>
  );
}

export default function AdminStudy() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await fetchStudySummary());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const download = async () => {
    try {
      const csv = await fetchStudyCsv();
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      const a = Object.assign(document.createElement("a"), { href: url, download: `cybercity-study-${new Date().toISOString().slice(0, 10)}.csv` });
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Awareness Study</h1>
          <p className="mt-0.5 text-sm text-[#8B949E]">15-question quiz before the first play and after a 30-minute session. Scores out of 15.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={download} className="flex items-center gap-1.5 rounded-md border border-[#30363D] px-3 py-1.5 text-sm text-[#E6EDF3] hover:border-slate-500">
            <Download size={14} /> Export CSV (anonymised)
          </button>
          <button onClick={load} className="flex items-center gap-1.5 rounded-md bg-cyan-500 px-3 py-1.5 text-sm font-semibold text-black hover:bg-cyan-400">
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
          </button>
        </div>
      </div>

      {error && <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm text-red-300">{error}</p>}

      {data && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            <Tile label="Agreed to take part" value={data.counts.agreed} sub={`${data.counts.declined} declined · ${data.counts.withdrawn} withdrew`} />
            <Tile label="Finished both tests" value={data.counts.paired} sub={`${data.counts.preTaken} took the pre-test`} />
            <Tile label="Mean pre → post" value={`${fmt(data.pre.mean, 1)} → ${fmt(data.post.mean, 1)}`} sub={`${fmt(data.prePct, 1)}% → ${fmt(data.postPct, 1)}%`} />
            <Tile label="Mean improvement" value={data.improvement.mean === null ? "–" : `${data.improvement.mean > 0 ? "+" : ""}${fmt(data.improvement.mean, 2)}`} sub={`median ${fmt(data.improvement.median, 1)}`} />
            <Tile label="p-value (paired t-test)" value={data.tTest?.p === null || !data.tTest ? "–" : data.tTest.p < 0.001 ? "< 0.001" : fmt(data.tTest.p, 3)} sub={data.tTest?.significant ? "significant at 0.05" : "not significant / n/a"} />
          </div>

          <section className="rounded-xl border border-[#30363D] bg-[#161B22] p-5">
            <h2 className="text-sm font-semibold text-white">Result</h2>
            <p className="mt-2 text-sm text-[#E6EDF3]">{verdict(data.tTest)}</p>
            <table className="mt-4 w-full max-w-xl text-left text-xs">
              <thead className="text-[#8B949E]">
                <tr>
                  {["", "n", "Mean", "Median", "SD", "Min", "Max"].map((h) => (
                    <th key={h} className="border-b border-[#30363D] px-2 py-1.5 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="tabular-nums text-[#E6EDF3]">
                {[
                  ["Pre-test", data.pre],
                  ["Post-test", data.post],
                  ["Improvement", data.improvement],
                ].map(([name, d]) => (
                  <tr key={name} className="border-b border-[#30363D]/50">
                    <td className="px-2 py-1.5 text-[#8B949E]">{name}</td>
                    <td className="px-2 py-1.5">{d.n}</td>
                    <td className="px-2 py-1.5">{fmt(d.mean)}</td>
                    <td className="px-2 py-1.5">{fmt(d.median, 1)}</td>
                    <td className="px-2 py-1.5">{fmt(d.sd)}</td>
                    <td className="px-2 py-1.5">{d.min ?? "–"}</td>
                    <td className="px-2 py-1.5">{d.max ?? "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.medianMinutesBetween !== null && <p className="mt-2 text-xs text-[#8B949E]">Median time between the tests: {Math.round(data.medianMinutesBetween)} min.</p>}
          </section>

          <section className="rounded-xl border border-[#30363D] bg-[#161B22] p-5">
            <h2 className="text-sm font-semibold text-white">Correct answers per question</h2>
            <p className="mt-0.5 text-xs text-[#8B949E]">Participants who finished both tests</p>
            <div className="mb-2 mt-3 flex gap-4 text-xs text-[#8B949E]">
              {[
                ["Pre-test", PRE],
                ["Post-test", POST],
              ].map(([l, c]) => (
                <span key={l} className="flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: c }} />
                  {l}
                </span>
              ))}
            </div>
            {data.counts.paired === 0 ? (
              <p className="py-8 text-center text-sm text-[#8B949E]">No one has finished both tests yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart
                  data={data.perQuestion.map((q) => ({ ...q, label: `${q.id} ${q.topic}`, pre: Math.round(q.preRate * 100), post: Math.round(q.postRate * 100) }))}
                  margin={{ left: -12, right: 8, top: 4, bottom: 40 }}
                  barGap={1}
                >
                  <CartesianGrid vertical={false} stroke={GRID} strokeDasharray="3 3" />
                  <XAxis dataKey="label" tick={{ fill: INK_2, fontSize: 10 }} angle={-40} textAnchor="end" interval={0} axisLine={{ stroke: GRID }} tickLine={false} />
                  <YAxis domain={[0, 100]} unit="%" tick={{ fill: INK_2, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip {...tooltipStyle} formatter={(v, n) => [`${v}%`, n]} />
                  <Bar dataKey="pre" name="Pre-test" fill={PRE} radius={[3, 3, 0, 0]} maxBarSize={14} />
                  <Bar dataKey="post" name="Post-test" fill={POST} radius={[3, 3, 0, 0]} maxBarSize={14} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </section>

          <p className="text-xs text-[#8B949E]">
            Generated {new Date(data.generatedAt).toLocaleString()} · quiz {data.version} · withdrawn participants are excluded everywhere.
          </p>
        </>
      )}
    </div>
  );
}
