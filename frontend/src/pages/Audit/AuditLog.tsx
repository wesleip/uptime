import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  IconClipboardList,
  IconRefresh,
  IconChevronDown,
  IconChevronUp,
  IconFilter,
  IconDownload,
} from "@tabler/icons-react";
import api from "../../services/api";

/* ================================================================
   TYPES
   ================================================================ */
interface AuditEntry {
  id: number;
  user_id: number | null;
  username: string;
  action: string;
  action_label: string;
  entity_id: number | null;
  entity_name: string;
  changes: Record<string, { from: unknown; to: unknown }> | null;
  created_at: string;
}

interface Actor {
  user_id: number | null;
  username: string;
}

/* ================================================================
   HELPERS
   ================================================================ */
function relTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleString([], {
    day: "2-digit", month: "2-digit", year: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  });
}

function fmtVal(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (Array.isArray(v)) return v.length ? v.join(", ") : "—";
  return String(v);
}

/* ================================================================
   ACTION BADGE
   ================================================================ */
const ACTION_STYLE: Record<string, string> = {
  CREATED:       "bg-success/10 text-success border-success/20",
  UPDATED:       "bg-primary/10 text-primary border-primary/20",
  DELETED:       "bg-error/10 text-error border-error/20",
  PAUSED:        "bg-neutral-medium text-secondary-light border-neutral-medium",
  RESUMED:       "bg-blue-500/10 text-blue-500 border-blue-500/20",
  BATCH_PAUSED:  "bg-neutral-medium text-secondary-light border-neutral-medium",
  BATCH_RESUMED: "bg-blue-500/10 text-blue-500 border-blue-500/20",
  BATCH_DELETED: "bg-error/10 text-error border-error/20",
};

function ActionBadge({ action, label }: { action: string; label: string }) {
  const cls = ACTION_STYLE[action] ?? "bg-neutral-light text-secondary-light border-neutral-medium";
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${cls}`}>
      {label}
    </span>
  );
}

/* ================================================================
   CHANGES EXPAND ROW
   ================================================================ */
function ChangesDetail({ changes }: { changes: AuditEntry["changes"] }) {
  const [open, setOpen] = useState(false);
  if (!changes || Object.keys(changes).length === 0) return <span className="text-secondary-light text-xs">—</span>;

  return (
    <div>
      <button
        onClick={() => setOpen((p) => !p)}
        className="flex items-center gap-1 text-xs text-primary hover:underline"
      >
        {Object.keys(changes).length} field{Object.keys(changes).length !== 1 ? "s" : ""} changed
        {open ? <IconChevronUp size={12} /> : <IconChevronDown size={12} />}
      </button>
      {open && (
        <div className="mt-1.5 space-y-1 pl-2 border-l-2 border-neutral-medium">
          {Object.entries(changes).map(([field, { from, to }]) => (
            <div key={field} className="text-xs">
              <span className="font-medium text-secondary">{field}: </span>
              <span className="text-error line-through opacity-70">{fmtVal(from)}</span>
              <span className="text-secondary-light mx-1">→</span>
              <span className="text-success">{fmtVal(to)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ================================================================
   ACTIONS
   ================================================================ */
const ALL_ACTIONS = [
  "CREATED", "UPDATED", "DELETED",
  "PAUSED", "RESUMED",
  "BATCH_PAUSED", "BATCH_RESUMED", "BATCH_DELETED",
];

const ACTION_LABELS: Record<string, string> = {
  CREATED: "Created", UPDATED: "Updated", DELETED: "Deleted",
  PAUSED: "Paused", RESUMED: "Resumed",
  BATCH_PAUSED: "Batch paused", BATCH_RESUMED: "Batch resumed", BATCH_DELETED: "Batch deleted",
};

/* ================================================================
   MAIN PAGE
   ================================================================ */
export default function AuditLog() {
  const navigate = useNavigate();

  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [total, setTotal]     = useState(0);
  const [loading, setLoading] = useState(true);
  const [actors, setActors]   = useState<Actor[]>([]);

  // Filters
  const [filterAction, setFilterAction] = useState("");
  const [filterUser, setFilterUser]     = useState("");
  const [filterSince, setFilterSince]   = useState("");
  const [filterUntil, setFilterUntil]   = useState("");
  const [showFilters, setShowFilters]   = useState(false);

  // Pagination
  const [offset, setOffset] = useState(0);
  const LIMIT = 50;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("limit", String(LIMIT));
      params.set("offset", String(offset));
      if (filterAction) params.set("action", filterAction);
      if (filterUser)   params.set("user_id", filterUser);
      if (filterSince)  params.set("since", new Date(filterSince).toISOString());
      if (filterUntil)  params.set("until", new Date(filterUntil).toISOString());

      const res = await api.get(`/api/v1/audit/?${params}`);
      setEntries(res.data.entries);
      setTotal(res.data.total);
    } catch {
      // silently fail
    } finally {
      setLoading(false);
    }
  }, [offset, filterAction, filterUser, filterSince, filterUntil]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    api.get("/api/v1/audit/actors/").then((r) => setActors(r.data.actors)).catch(() => {});
  }, []);

  function applyFilters() { setOffset(0); load(); }
  function clearFilters() {
    setFilterAction(""); setFilterUser("");
    setFilterSince(""); setFilterUntil("");
    setOffset(0);
  }

  async function exportCsv() {
    const params = new URLSearchParams();
    if (filterAction) params.set("action", filterAction);
    if (filterUser)   params.set("user_id", filterUser);
    if (filterSince)  params.set("since", new Date(filterSince).toISOString());
    if (filterUntil)  params.set("until", new Date(filterUntil).toISOString());

    const res = await api.get(`/api/v1/audit/export?${params}`, { responseType: "blob" });
    const url = URL.createObjectURL(new Blob([res.data], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = res.headers["content-disposition"]?.match(/filename=(.+)/)?.[1] ?? "audit_log.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const totalPages = Math.max(1, Math.ceil(total / LIMIT));
  const currentPage = Math.floor(offset / LIMIT) + 1;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-primary/10 text-primary">
            <IconClipboardList size={20} />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-secondary">Audit Log</h1>
            <p className="text-sm text-secondary-light">
              Complete history of service changes by all users
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowFilters((p) => !p)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-sm transition-colors
              ${showFilters
                ? "bg-primary/10 border-primary/20 text-primary"
                : "bg-surface border-neutral-medium text-secondary-light hover:text-secondary hover:bg-surface-hover"}`}
          >
            <IconFilter size={14} />
            Filters
            {(filterAction || filterUser || filterSince || filterUntil) && (
              <span className="ml-1 w-1.5 h-1.5 rounded-full bg-primary" />
            )}
          </button>
          <button
            onClick={exportCsv}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-medium bg-surface text-secondary-light hover:text-secondary hover:bg-surface-hover text-sm transition-colors"
          >
            <IconDownload size={14} />
            Export CSV
          </button>
          <button
            onClick={load}
            className="p-1.5 rounded-lg text-secondary-light hover:text-secondary hover:bg-surface-hover transition-colors border border-neutral-medium"
          >
            <IconRefresh size={16} />
          </button>
        </div>
      </div>

      {/* Filters panel */}
      {showFilters && (
        <div className="rounded-xl border border-neutral-medium bg-surface p-4 space-y-3">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Action */}
            <div>
              <label className="text-xs text-secondary-light mb-1 block">Action</label>
              <select
                value={filterAction}
                onChange={(e) => setFilterAction(e.target.value)}
                className="w-full rounded-lg border border-neutral-medium bg-surface text-secondary text-sm px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary/40"
              >
                <option value="">All actions</option>
                {ALL_ACTIONS.map((a) => (
                  <option key={a} value={a}>{ACTION_LABELS[a]}</option>
                ))}
              </select>
            </div>

            {/* User */}
            <div>
              <label className="text-xs text-secondary-light mb-1 block">User</label>
              <select
                value={filterUser}
                onChange={(e) => setFilterUser(e.target.value)}
                className="w-full rounded-lg border border-neutral-medium bg-surface text-secondary text-sm px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary/40"
              >
                <option value="">All users</option>
                {actors.map((a) => (
                  <option key={a.user_id ?? a.username} value={a.user_id ?? ""}>
                    {a.username}
                  </option>
                ))}
              </select>
            </div>

            {/* Since */}
            <div>
              <label className="text-xs text-secondary-light mb-1 block">From</label>
              <input
                type="datetime-local"
                value={filterSince}
                onChange={(e) => setFilterSince(e.target.value)}
                className="w-full rounded-lg border border-neutral-medium bg-surface text-secondary text-sm px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
            </div>

            {/* Until */}
            <div>
              <label className="text-xs text-secondary-light mb-1 block">Until</label>
              <input
                type="datetime-local"
                value={filterUntil}
                onChange={(e) => setFilterUntil(e.target.value)}
                className="w-full rounded-lg border border-neutral-medium bg-surface text-secondary text-sm px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
            </div>
          </div>

          <div className="flex gap-2 justify-end">
            <button
              onClick={clearFilters}
              className="px-3 py-1.5 rounded-lg text-secondary-light text-sm hover:bg-surface-hover transition-colors border border-neutral-medium"
            >
              Clear
            </button>
            <button
              onClick={applyFilters}
              className="px-3 py-1.5 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary/90 transition-colors"
            >
              Apply
            </button>
          </div>
        </div>
      )}

      {/* Summary */}
      {!loading && (
        <p className="text-xs text-secondary-light">
          {total === 0 ? "No entries found" : `${total} entr${total === 1 ? "y" : "ies"} — page ${currentPage} of ${totalPages}`}
        </p>
      )}

      {/* Table */}
      <div className="rounded-xl border border-neutral-medium overflow-hidden bg-surface">
        {loading ? (
          <div className="flex items-center justify-center h-40 text-secondary-light text-sm">Loading…</div>
        ) : entries.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 gap-2 text-secondary-light">
            <IconClipboardList size={28} className="opacity-40" />
            <p className="text-sm">No audit entries found</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-medium bg-neutral-light/40">
                <th className="px-4 py-2.5 text-left text-xs font-medium text-secondary-light w-36">Time</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-secondary-light w-28">User</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-secondary-light w-32">Action</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-secondary-light">Service</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-secondary-light">Changes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-medium">
              {entries.map((e) => (
                <tr key={e.id} className="hover:bg-surface-hover transition-colors">
                  {/* Time */}
                  <td className="px-4 py-3 text-secondary-light text-xs whitespace-nowrap" title={fmtDate(e.created_at)}>
                    {relTime(e.created_at)}
                    <p className="text-[10px] opacity-60 mt-0.5">{fmtDate(e.created_at)}</p>
                  </td>

                  {/* User */}
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-6 h-6 rounded-full bg-primary/15 text-primary text-[10px] font-bold flex items-center justify-center flex-shrink-0">
                        {e.username.slice(0, 2).toUpperCase()}
                      </span>
                      <span className="text-secondary text-xs font-medium truncate max-w-[80px]">{e.username}</span>
                    </span>
                  </td>

                  {/* Action */}
                  <td className="px-4 py-3">
                    <ActionBadge action={e.action} label={e.action_label} />
                  </td>

                  {/* Service */}
                  <td className="px-4 py-3">
                    {e.entity_id && e.action !== "DELETED" && e.action !== "BATCH_DELETED" ? (
                      <button
                        onClick={() => navigate(`/service-details/${e.entity_id}`)}
                        className="text-primary hover:underline text-sm font-medium text-left"
                      >
                        {e.entity_name}
                      </button>
                    ) : (
                      <span className="text-secondary text-sm font-medium">{e.entity_name}</span>
                    )}
                  </td>

                  {/* Changes */}
                  <td className="px-4 py-3">
                    <ChangesDetail changes={e.changes} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination */}
      {!loading && totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <button
            onClick={() => setOffset(Math.max(0, offset - LIMIT))}
            disabled={offset === 0}
            className="px-3 py-1.5 text-sm rounded-lg bg-surface border border-neutral-medium text-secondary hover:bg-surface-hover disabled:opacity-40 transition-colors"
          >
            Previous
          </button>
          <span className="text-sm text-secondary-light">
            Page {currentPage} of {totalPages}
          </span>
          <button
            onClick={() => setOffset(offset + LIMIT)}
            disabled={offset + LIMIT >= total}
            className="px-3 py-1.5 text-sm rounded-lg bg-surface border border-neutral-medium text-secondary hover:bg-surface-hover disabled:opacity-40 transition-colors"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
