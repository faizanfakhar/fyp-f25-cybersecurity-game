// ============================================================
// AdminUsers.jsx — User management (FR-10, FR-10a, FR-10b, FR-10c)
// Search, filter, paginate, suspend / reactivate / delete, audit log.
// ============================================================

import { useCallback, useEffect, useMemo, useState } from "react";
import { Ban, CheckCircle, Loader2, Search, Trash2, X } from "lucide-react";
import {
  deleteAdminUser,
  fetchAdminAudit,
  setAdminUserActive,
} from "../../services/apiService";

const PAGE_SIZE = 10;

const ACTION_LABELS = {
  "user.suspend": "Suspended",
  "user.reactivate": "Reactivated",
  "user.delete": "Deleted",
};

const fmtDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
};

// ─── Confirm dialog ──────────────────────────────────────────
function ConfirmDialog({ action, busy, error, onCancel, onConfirm }) {
  const [reason, setReason] = useState("");
  const copy = {
    suspend: {
      title: "Suspend this account?",
      body: "The player is signed out immediately and cannot log in until reactivated.",
      button: "Suspend",
      tone: "bg-yellow-500 hover:bg-yellow-400 text-black",
    },
    reactivate: {
      title: "Reactivate this account?",
      body: "The player can log in again.",
      button: "Reactivate",
      tone: "bg-green-500 hover:bg-green-400 text-black",
    },
    delete: {
      title: "Permanently delete this account?",
      body: "The login and profile are removed. This cannot be undone.",
      button: "Delete permanently",
      tone: "bg-red-500 hover:bg-red-400 text-white",
    },
  }[action.type];

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4" role="dialog" aria-modal="true">
      <div className="bg-[#161B22] border border-[#30363D] rounded-2xl max-w-md w-full p-6">
        <h3 className="text-white font-bold text-lg mb-1">{copy.title}</h3>
        <p className="text-[#8B949E] text-sm mb-1">
          {action.user.displayName || "Unnamed"} · {action.user.email}
        </p>
        <p className="text-[#C9D1D9] text-sm mb-4">{copy.body}</p>
        {action.type === "suspend" && (
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={200}
            placeholder="Reason (optional, saved in the audit log)"
            className="w-full bg-[#0D1117] border border-[#30363D] rounded-lg px-3 py-2 text-sm text-white mb-4"
          />
        )}
        {error && <p className="text-red-400 text-sm mb-3" role="alert">{error}</p>}
        <div className="flex gap-3 justify-end">
          <button onClick={onCancel} disabled={busy}
            className="border border-[#30363D] text-[#8B949E] hover:text-white px-4 py-2 rounded-lg text-sm">Cancel</button>
          <button onClick={() => onConfirm(reason)} disabled={busy}
            className={`px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 disabled:opacity-60 ${copy.tone}`}>
            {busy && <Loader2 size={14} className="animate-spin" />} {copy.button}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Audit log ───────────────────────────────────────────────
function AuditLog() {
  const [logs, setLogs] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchAdminAudit().then((d) => setLogs(d.logs)).catch((e) => setError(e.message));
  }, []);

  if (error) return <p className="p-6 text-red-400 text-sm">{error}</p>;
  if (!logs) return <div className="p-8 text-center"><Loader2 className="animate-spin text-[#8B949E] mx-auto" size={20} /></div>;
  if (logs.length === 0) return <p className="p-8 text-center text-[#8B949E] text-sm">No admin actions recorded yet.</p>;

  return (
    <table className="w-full">
      <thead>
        <tr className="border-b border-[#30363D]">
          {["When", "Action", "Target", "Admin", "Reason"].map((h) => (
            <th key={h} className="px-6 py-3 text-left text-xs font-medium text-[#8B949E] uppercase tracking-wider">{h}</th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-[#30363D]">
        {logs.map((log) => (
          <tr key={log.id}>
            <td className="px-6 py-3 text-[#8B949E] text-xs whitespace-nowrap">{fmtDate(log.createdAt)}</td>
            <td className="px-6 py-3 text-[#E6EDF3] text-sm">{ACTION_LABELS[log.action] || log.action}</td>
            <td className="px-6 py-3 text-[#E6EDF3] text-sm">{log.targetEmail || log.targetUid}</td>
            <td className="px-6 py-3 text-[#8B949E] text-xs font-mono">{log.adminUid}</td>
            <td className="px-6 py-3 text-[#8B949E] text-sm">{log.reason || "—"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ─── Main ────────────────────────────────────────────────────
export default function AdminUsers({ users, currentUid, onChanged }) {
  const [tab, setTab] = useState("users");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(0);
  const [action, setAction] = useState(null); // { type, user }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return users.filter((u) => {
      const active = u.isActive !== false;
      if (roleFilter !== "all" && (u.role || "player") !== roleFilter) return false;
      if (statusFilter === "active" && !active) return false;
      if (statusFilter === "suspended" && active) return false;
      if (!needle) return true;
      return `${u.displayName || ""} ${u.email || ""}`.toLowerCase().includes(needle);
    });
  }, [users, search, roleFilter, statusFilter]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const rows = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  const openAction = useCallback((type, user) => { setError(""); setAction({ type, user }); }, []);

  const confirm = async (reason) => {
    setBusy(true);
    setError("");
    try {
      const { type, user } = action;
      if (type === "delete") await deleteAdminUser(user.id);
      else await setAdminUserActive(user.id, type === "reactivate", reason);
      setToast(`${ACTION_LABELS[`user.${type}`]}: ${user.email}`);
      setAction(null);
      await onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const reset = (setter) => (e) => { setter(e.target.value); setPage(0); };
  const select = "bg-[#0D1117] border border-[#30363D] rounded-lg px-3 py-2 text-sm text-[#E6EDF3]";

  return (
    <div className="bg-[#161B22] border border-[#30363D] rounded-xl overflow-hidden">
      <div className="px-6 pt-4 border-b border-[#30363D] flex gap-6">
        {[["users", "Users"], ["audit", "Audit log"]].map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)}
            className={`pb-3 text-sm font-medium border-b-2 ${tab === id ? "border-cyan-400 text-cyan-400" : "border-transparent text-[#8B949E] hover:text-white"}`}>
            {label}
          </button>
        ))}
      </div>

      {toast && (
        <div className="mx-6 mt-4 flex items-center justify-between bg-green-500/10 border border-green-500/30 text-green-300 text-sm rounded-lg px-4 py-2" role="status">
          {toast}
          <button onClick={() => setToast("")} aria-label="Dismiss"><X size={14} /></button>
        </div>
      )}

      {tab === "audit" ? <AuditLog /> : (
        <>
          <div className="p-6 flex flex-wrap gap-3">
            <div className="relative flex-1 min-w-56">
              <Search size={15} className="absolute left-3 top-3 text-[#8B949E]" />
              <input value={search} onChange={reset(setSearch)} placeholder="Search name or email"
                aria-label="Search users"
                className="w-full bg-[#0D1117] border border-[#30363D] rounded-lg pl-9 pr-3 py-2 text-sm text-white" />
            </div>
            <select value={roleFilter} onChange={reset(setRoleFilter)} className={select} aria-label="Filter by role">
              <option value="all">All roles</option>
              <option value="player">Players</option>
              <option value="admin">Admins</option>
            </select>
            <select value={statusFilter} onChange={reset(setStatusFilter)} className={select} aria-label="Filter by status">
              <option value="all">Any status</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>

          {rows.length === 0 ? (
            <p className="p-8 text-center text-[#8B949E] text-sm">No users match these filters.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-[#30363D]">
                    {["Name", "Email", "Role", "Registered", "Score", "Status", "Actions"].map((h) => (
                      <th key={h} className="px-6 py-3 text-left text-xs font-medium text-[#8B949E] uppercase tracking-wider">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#30363D]">
                  {rows.map((u) => {
                    const active = u.isActive !== false;
                    const protectedUser = u.role === "admin" || u.id === currentUid;
                    return (
                      <tr key={u.id} className="hover:bg-[#0D1117]">
                        <td className="px-6 py-3 text-[#E6EDF3] text-sm font-medium">{u.displayName || "—"}</td>
                        <td className="px-6 py-3 text-[#8B949E] text-sm">{u.email || "—"}</td>
                        <td className="px-6 py-3 text-[#8B949E] text-sm capitalize">{u.role || "player"}</td>
                        <td className="px-6 py-3 text-[#8B949E] text-xs whitespace-nowrap">{u.createdAt ? new Date(u.createdAt).toLocaleDateString() : "—"}</td>
                        <td className="px-6 py-3 text-[#E6EDF3] text-sm">{(u.totalScore || 0).toLocaleString()}</td>
                        <td className="px-6 py-3">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${active ? "bg-green-500/10 text-green-400" : "bg-red-500/10 text-red-400"}`}>
                            {active ? "Active" : "Suspended"}
                          </span>
                        </td>
                        <td className="px-6 py-3">
                          {protectedUser ? (
                            <span className="text-[#8B949E] text-xs">{u.id === currentUid ? "You" : "Protected"}</span>
                          ) : (
                            <div className="flex gap-2">
                              {active ? (
                                <button onClick={() => openAction("suspend", u)} title="Suspend" aria-label={`Suspend ${u.email}`}
                                  className="p-2 min-w-11 min-h-11 flex items-center justify-center rounded-lg border border-[#30363D] text-yellow-400 hover:bg-yellow-500/10">
                                  <Ban size={15} />
                                </button>
                              ) : (
                                <button onClick={() => openAction("reactivate", u)} title="Reactivate" aria-label={`Reactivate ${u.email}`}
                                  className="p-2 min-w-11 min-h-11 flex items-center justify-center rounded-lg border border-[#30363D] text-green-400 hover:bg-green-500/10">
                                  <CheckCircle size={15} />
                                </button>
                              )}
                              <button onClick={() => openAction("delete", u)} title="Delete" aria-label={`Delete ${u.email}`}
                                className="p-2 min-w-11 min-h-11 flex items-center justify-center rounded-lg border border-[#30363D] text-red-400 hover:bg-red-500/10">
                                <Trash2 size={15} />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="px-6 py-3 border-t border-[#30363D] flex items-center justify-between text-xs text-[#8B949E]">
            <span>{filtered.length} user{filtered.length === 1 ? "" : "s"}</span>
            <div className="flex items-center gap-3">
              <button disabled={safePage === 0} onClick={() => setPage(safePage - 1)}
                className="px-3 py-1.5 border border-[#30363D] rounded-lg disabled:opacity-40 hover:text-white">Previous</button>
              <span>Page {safePage + 1} / {pageCount}</span>
              <button disabled={safePage >= pageCount - 1} onClick={() => setPage(safePage + 1)}
                className="px-3 py-1.5 border border-[#30363D] rounded-lg disabled:opacity-40 hover:text-white">Next</button>
            </div>
          </div>
        </>
      )}

      {action && (
        <ConfirmDialog action={action} busy={busy} error={error}
          onCancel={() => setAction(null)} onConfirm={confirm} />
      )}
    </div>
  );
}
