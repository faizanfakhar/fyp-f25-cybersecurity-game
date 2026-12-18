// ============================================================
// AdminAnalytics.jsx — CyberCity gameplay analytics (Phase 9).
// Everything is aggregated on the server (GET /api/admin/analytics):
// the browser receives totals and rates, never raw attempts.
//
// Colours: one hue for single-series charts; blue + orange for the
// two-series ones (validated for colour-blind separation and contrast
// on the #161B22 card surface). Every chart has a hover tooltip and
// a table view.
// ============================================================

import { useCallback, useEffect, useMemo, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { RefreshCw, Table2, BarChart2 } from "lucide-react";
import { fetchAdminAnalytics } from "../../services/apiService";

const SERIES_1 = "#338ced";
const SERIES_2 = "#e76624";
const GRID = "#30363D";
const INK_2 = "#8B949E";

const GROUPS = [
  ["all", "Everyone"],
  ["players", "Players (no admins)"],
  ["admins", "Admins"],
  ["ngplus", "New Game+ players"],
  ["mobile", "Played in the mobile app"],
  ["web", "Played in the browser"],
];

const pct = (r) => (r === null || r === undefined ? "–" : `${Math.round(r * 100)}%`);
const secs = (ms) => (ms === null || ms === undefined ? "–" : `${(ms / 1000).toFixed(1)} s`);
const isoDay = (d) => d.toISOString().slice(0, 10);

const tooltipStyle = {
  contentStyle: { backgroundColor: "#0D1117", border: "1px solid #30363D", borderRadius: 8, color: "#E6EDF3", fontSize: 12 },
  itemStyle: { color: "#E6EDF3" },
  labelStyle: { color: "#E6EDF3", fontWeight: 600 },
  cursor: { fill: "rgba(139,148,158,0.08)" },
};
const axisTick = { fill: INK_2, fontSize: 11 };

function Card({ title, subtitle, table, children, empty }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <section className="rounded-xl border border-[#30363D] bg-[#161B22] p-5">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-white">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-[#8B949E]">{subtitle}</p>}
        </div>
        {table && !empty && (
          <button
            onClick={() => setAsTable((v) => !v)}
            className="flex items-center gap-1.5 rounded-md border border-[#30363D] px-2 py-1 text-xs text-[#8B949E] hover:text-white"
          >
            {asTable ? <BarChart2 size={13} /> : <Table2 size={13} />}
            {asTable ? "Chart" : "Table"}
          </button>
        )}
      </div>
      {empty ? <p className="py-8 text-center text-sm text-[#8B949E]">No play in this range yet.</p> : asTable ? <DataTable {...table} /> : children}
    </section>
  );
}

function DataTable({ columns, rows }) {
  return (
    <div className="max-h-80 overflow-auto">
      <table className="w-full text-left text-xs">
        <thead className="sticky top-0 bg-[#161B22] text-[#8B949E]">
          <tr>
            {columns.map(([key, label]) => (
              <th key={key} className="border-b border-[#30363D] px-2 py-1.5 font-medium">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="text-[#E6EDF3]">
          {rows.map((row, i) => (
            <tr key={i} className="border-b border-[#30363D]/50">
              {columns.map(([key, , fmt]) => (
                <td key={key} className="px-2 py-1.5 tabular-nums">
                  {fmt ? fmt(row[key], row) : row[key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Legend({ items }) {
  return (
    <div className="mb-2 flex flex-wrap gap-4 text-xs text-[#8B949E]">
      {items.map(([label, color]) => (
        <span key={label} className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: color }} />
          {label}
        </span>
      ))}
    </div>
  );
}

function Tile({ label, value, sub }) {
  return (
    <div className="rounded-xl border border-[#30363D] bg-[#161B22] p-4">
      <p className="text-xs text-[#8B949E]">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-white">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-[#8B949E]">{sub}</p>}
    </div>
  );
}

/** Horizontal bars of a 0..1 rate; height grows with the rows. */
function RateBars({ rows, labelKey, detail }) {
  const data = rows.map((r) => ({ ...r, ratePct: r.successRate === null ? 0 : Math.round(r.successRate * 100) }));
  return (
    <ResponsiveContainer width="100%" height={Math.max(160, data.length * 26 + 40)}>
      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 24, top: 4, bottom: 4 }} barCategoryGap={4}>
        <CartesianGrid horizontal={false} stroke={GRID} strokeDasharray="3 3" />
        <XAxis type="number" domain={[0, 100]} unit="%" tick={axisTick} axisLine={false} tickLine={false} />
        <YAxis type="category" dataKey={labelKey} width={170} tick={axisTick} axisLine={false} tickLine={false} />
        <Tooltip {...tooltipStyle} formatter={(v, _n, item) => [`${v}% blocked · ${detail(item.payload)}`, "Success"]} />
        <Bar dataKey="ratePct" fill={SERIES_1} radius={[0, 4, 4, 0]} maxBarSize={16} name="Success rate" />
      </BarChart>
    </ResponsiveContainer>
  );
}

export default function AdminAnalytics() {
  const [filters, setFilters] = useState(() => {
    const to = new Date();
    const from = new Date(to.getTime() - 29 * 24 * 60 * 60 * 1000);
    return { from: isoDay(from), to: isoDay(to), group: "all" };
  });
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [gameId, setGameId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await fetchAdminAnalytics(filters));
    } catch (err) {
      setError(Array.isArray(err.details) ? err.details.join(" ") : err.message);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    load();
  }, [load]);

  const games = data?.miniGames ?? [];
  const game = games.find((g) => g.gameId === gameId) ?? games[0];
  const empty = !data || data.totals.attempts === 0;
  const mobileShare = useMemo(() => {
    const m = data?.platforms.find((p) => p.platform === "mobile")?.encounters ?? 0;
    return data?.totals.attempts ? m / data.totals.attempts : null;
  }, [data]);

  const setFilter = (key) => (e) => setFilters((f) => ({ ...f, [key]: e.target.value }));
  const input = "rounded-md border border-[#30363D] bg-[#0D1117] px-2 py-1.5 text-sm text-[#E6EDF3]";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Gameplay Analytics</h1>
        <p className="mt-0.5 text-sm text-[#8B949E]">Finished CyberCity attacks, aggregated on the server.</p>
      </div>

      {/* Filters: one row above every chart */}
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-[#30363D] bg-[#161B22] p-4">
        <label className="flex flex-col gap-1 text-xs text-[#8B949E]">
          From
          <input type="date" value={filters.from} max={filters.to} onChange={setFilter("from")} className={input} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-[#8B949E]">
          To
          <input type="date" value={filters.to} min={filters.from} onChange={setFilter("to")} className={input} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-[#8B949E]">
          Group
          <select value={filters.group} onChange={setFilter("group")} className={input}>
            {GROUPS.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button
          onClick={() => setFilters((f) => ({ ...f, from: "", to: "" }))}
          className="rounded-md border border-[#30363D] px-3 py-1.5 text-sm text-[#8B949E] hover:text-white"
        >
          All time
        </button>
        <button onClick={load} className="ml-auto flex items-center gap-1.5 rounded-md bg-cyan-500 px-3 py-1.5 text-sm font-semibold text-black hover:bg-cyan-400">
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      </div>

      {error && <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm text-red-300">{error}</p>}
      {data?.truncated && (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-sm text-amber-300">
          Only the latest 5,000 attacks in this range were counted: narrow the dates for exact figures.
        </p>
      )}

      {data && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            <Tile label="Attacks finished" value={data.totals.attempts.toLocaleString()} sub={`${data.totals.players} players`} />
            <Tile label="Blocked" value={pct(data.totals.successRate)} sub={`${data.totals.contained} contained · ${data.totals.breach} breached`} />
            <Tile label="Avg time to detect" value={secs(data.totals.avgDetectMs)} sub="begin → verdict, blocked only" />
            <Tile label="Players in group" value={data.totals.users.toLocaleString()} />
            <Tile label="Played in the app" value={pct(mobileShare)} sub="share of attacks" />
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            <Card
              title="Success rate by attack type"
              subtitle="Share of finished attacks the player blocked"
              empty={empty}
              table={{
                columns: [["attackType", "Attack type"], ["attempts", "Attempts"], ["blocked", "Blocked"], ["successRate", "Rate", pct], ["avgDetectMs", "Avg detect", secs]],
                rows: data.byAttackType,
              }}
            >
              <RateBars rows={data.byAttackType} labelKey="attackType" detail={(r) => `${r.blocked}/${r.attempts}`} />
            </Card>

            <Card
              title="Average time to detect by attack type"
              subtitle="Seconds from starting the defence to the verdict, blocked attacks only"
              empty={empty}
              table={{ columns: [["attackType", "Attack type"], ["blocked", "Blocked"], ["avgDetectMs", "Avg detect", secs]], rows: data.byAttackType }}
            >
              <ResponsiveContainer width="100%" height={Math.max(160, data.byAttackType.length * 26 + 40)}>
                <BarChart
                  data={data.byAttackType.map((r) => ({ ...r, seconds: r.avgDetectMs === null ? 0 : +(r.avgDetectMs / 1000).toFixed(1) }))}
                  layout="vertical"
                  margin={{ left: 8, right: 24, top: 4, bottom: 4 }}
                  barCategoryGap={4}
                >
                  <CartesianGrid horizontal={false} stroke={GRID} strokeDasharray="3 3" />
                  <XAxis type="number" unit=" s" tick={axisTick} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="attackType" width={170} tick={axisTick} axisLine={false} tickLine={false} />
                  <Tooltip {...tooltipStyle} formatter={(v, _n, item) => [`${v} s (${item.payload.blocked} blocked)`, "Avg time"]} />
                  <Bar dataKey="seconds" fill={SERIES_1} radius={[0, 4, 4, 0]} maxBarSize={16} />
                </BarChart>
              </ResponsiveContainer>
            </Card>
          </div>

          <Card
            title="Success rate by scenario"
            subtitle="Every scenario played in the range, in story order"
            empty={empty}
            table={{
              columns: [["number", "#"], ["title", "Scenario"], ["location", "Location"], ["attempts", "Attempts"], ["blocked", "Blocked"], ["contained", "Contained"], ["breach", "Breach"], ["successRate", "Rate", pct], ["avgDetectMs", "Avg detect", secs]],
              rows: data.byScenario,
            }}
          >
            <RateBars rows={data.byScenario.map((r) => ({ ...r, label: `#${r.number} ${r.title}` }))} labelKey="label" detail={(r) => `${r.blocked}/${r.attempts} · ${r.location}`} />
          </Card>

          <div className="grid gap-6 xl:grid-cols-2">
            <Card
              title="Location completion funnel"
              subtitle="Players who unlocked each location, and who blocked all of its required attacks"
              table={{ columns: [["name", "Location"], ["reached", "Reached"], ["completed", "Completed"], ["completionRate", "Completion", pct]], rows: data.funnel }}
              empty={data.totals.users === 0}
            >
              <Legend items={[["Reached", SERIES_1], ["Completed", SERIES_2]]} />
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={data.funnel} margin={{ left: -12, right: 8, top: 4, bottom: 4 }} barGap={2}>
                  <CartesianGrid vertical={false} stroke={GRID} strokeDasharray="3 3" />
                  <XAxis dataKey="name" tick={axisTick} axisLine={{ stroke: GRID }} tickLine={false} interval={0} />
                  <YAxis allowDecimals={false} tick={axisTick} axisLine={false} tickLine={false} />
                  <Tooltip {...tooltipStyle} />
                  <Bar dataKey="reached" name="Reached" fill={SERIES_1} radius={[4, 4, 0, 0]} maxBarSize={28} />
                  <Bar dataKey="completed" name="Completed" fill={SERIES_2} radius={[4, 4, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </Card>

            <Card
              title="Mini-game score distribution"
              subtitle={game ? `${game.runs} runs · ${pct(game.passRate)} passed · average ${game.avgScore}` : "Scores out of 1000"}
              empty={games.length === 0}
              table={game && { columns: [["range", "Score"], ["count", "Runs"]], rows: game.buckets }}
            >
              {game && (
                <>
                  <select value={game.gameId} onChange={(e) => setGameId(e.target.value)} className={`${input} mb-3`}>
                    {games.map((g) => (
                      <option key={g.gameId} value={g.gameId}>
                        {g.gameId} ({g.runs})
                      </option>
                    ))}
                  </select>
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={game.buckets} margin={{ left: -12, right: 8, top: 4, bottom: 4 }} barCategoryGap={2}>
                      <CartesianGrid vertical={false} stroke={GRID} strokeDasharray="3 3" />
                      <XAxis dataKey="range" tick={{ ...axisTick, fontSize: 10 }} axisLine={{ stroke: GRID }} tickLine={false} interval={0} />
                      <YAxis allowDecimals={false} tick={axisTick} axisLine={false} tickLine={false} />
                      <Tooltip {...tooltipStyle} formatter={(v) => [v, "Runs"]} labelFormatter={(l) => `Score ${l}`} />
                      <Bar dataKey="count" fill={SERIES_1} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </>
              )}
            </Card>
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            <Card title="Most-missed red flags" subtitle="Evidence players did not flag in Investigations and Red-Flag Hunts" empty={data.redFlags.length === 0}>
              <ul className="space-y-2.5">
                {data.redFlags.map((f) => (
                  <li key={`${f.scenarioId}|${f.flagId}`}>
                    <div className="flex justify-between gap-3 text-xs">
                      <span className="text-[#E6EDF3]">{f.label}</span>
                      <span className="shrink-0 tabular-nums text-[#8B949E]">
                        missed {f.missed}/{f.seen} ({pct(f.missRate)})
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#30363D]">
                        <div className="h-full rounded-full" style={{ width: pct(f.missRate), background: SERIES_2 }} />
                      </div>
                      <span className="w-40 truncate text-[11px] text-[#8B949E]">{f.title}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>

            <Card
              title="Upgrades"
              subtitle="Owned now by players in the group, and bought within the dates"
              table={{ columns: [["name", "Upgrade"], ["price", "Price", (v) => `Rs ${v.toLocaleString("en-PK")}`], ["owned", "Owned"], ["bought", "Bought in range"]], rows: data.upgrades }}
            >
              <Legend items={[["Owned", SERIES_1], ["Bought in range", SERIES_2]]} />
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={data.upgrades} margin={{ left: -12, right: 8, top: 4, bottom: 4 }} barGap={2}>
                  <CartesianGrid vertical={false} stroke={GRID} strokeDasharray="3 3" />
                  <XAxis dataKey="name" tick={axisTick} axisLine={{ stroke: GRID }} tickLine={false} interval={0} />
                  <YAxis allowDecimals={false} tick={axisTick} axisLine={false} tickLine={false} />
                  <Tooltip {...tooltipStyle} />
                  <Bar dataKey="owned" name="Owned" fill={SERIES_1} radius={[4, 4, 0, 0]} maxBarSize={32} />
                  <Bar dataKey="bought" name="Bought in range" fill={SERIES_2} radius={[4, 4, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            </Card>
          </div>

          <p className="text-xs text-[#8B949E]">
            Generated {new Date(data.generatedAt).toLocaleString()} · dates are whole UTC days · {data.filters.group === "all" ? "everyone" : GROUPS.find(([g]) => g === data.filters.group)?.[1]}
          </p>
        </>
      )}
    </div>
  );
}
