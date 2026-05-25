import { useEffect, useState, useCallback } from "react";
import toast from "react-hot-toast";
import {
  IconBell,
  IconCheck,
  IconTrash,
  IconPlus,
  IconX,
  IconAlertTriangle,
  IconCircleArrowDown,
  IconVolume3,
  IconShieldOff,
  IconRefresh,
  IconChevronDown,
  IconChevronUp,
  IconHistory,
} from "@tabler/icons-react";
import api from "../../services/api";

/* ================================================================
   TYPES
   ================================================================ */
interface Alert {
  id: number;
  service_id: number;
  service_name: string;
  type: "DOWN" | "DEGRADED" | "SSL_EXPIRY";
  status: "ACTIVE" | "ACKNOWLEDGED" | "RESOLVED";
  created_at: string;
  acknowledged_at: string | null;
  acknowledged_by: string | null;
  resolved_at: string | null;
}

interface AlertRule {
  id: number;
  service_id: number | null;
  service_name: string | null;
  min_consecutive_failures: number;
  min_recovery_checks: number;
  notify_down: boolean;
  notify_degraded: boolean;
  notify_recovery: boolean;
  enabled: boolean;
}

interface Silence {
  id: number;
  service_id: number | null;
  service_name: string | null;
  starts_at: string;
  ends_at: string | null;
  reason: string | null;
  created_by: string | null;
  created_at: string;
  is_active: boolean;
}

interface Service {
  id: number;
  name: string;
}

type Tab = "history" | "rules" | "silences";
type StatusFilter = "ALL" | "ACTIVE" | "ACKNOWLEDGED" | "RESOLVED";

/* ================================================================
   HELPERS
   ================================================================ */
function relTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleString([], {
    day: "2-digit", month: "2-digit", year: "2-digit",
    hour: "2-digit", minute: "2-digit",
  });
}

function StatusBadge({ status }: { status: Alert["status"] }) {
  const cfg: Record<Alert["status"], { cls: string; label: string }> = {
    ACTIVE:       { cls: "bg-error/10 text-error border border-error/20",          label: "Active" },
    ACKNOWLEDGED: { cls: "bg-warning/10 text-warning border border-warning/20",     label: "Acknowledged" },
    RESOLVED:     { cls: "bg-success/10 text-success border border-success/20",     label: "Resolved" },
  };
  const c = cfg[status];
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${c.cls}`}>
      {c.label}
    </span>
  );
}

function TypeBadge({ type }: { type: Alert["type"] }) {
  if (type === "DOWN")
    return <span className="inline-flex items-center gap-1 text-xs text-error font-medium"><IconCircleArrowDown size={13} /> DOWN</span>;
  if (type === "SSL_EXPIRY")
    return <span className="inline-flex items-center gap-1 text-xs text-orange-500 font-medium"><IconShieldOff size={13} /> SSL EXPIRY</span>;
  return <span className="inline-flex items-center gap-1 text-xs text-warning font-medium"><IconAlertTriangle size={13} /> DEGRADED</span>;
}

/* ================================================================
   TABS
   ================================================================ */
function TabBar({ active, onChange }: { active: Tab; onChange: (t: Tab) => void }) {
  const tabs: { id: Tab; label: string }[] = [
    { id: "history",  label: "Alert History" },
    { id: "rules",    label: "Alert Rules" },
    { id: "silences", label: "Silences" },
  ];
  return (
    <div className="flex gap-1 border-b border-neutral-medium mb-6">
      {tabs.map((t) => (
        <button
          key={t.id}
          onClick={() => onChange(t.id)}
          className={`px-4 py-2 text-sm font-medium transition-colors border-b-2 -mb-px
            ${active === t.id
              ? "border-primary text-primary"
              : "border-transparent text-secondary-light hover:text-secondary"}`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

/* ================================================================
   ALERT HISTORY TAB
   ================================================================ */
function AlertHistory() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<StatusFilter>("ACTIVE");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const q = filter === "ALL" ? "" : `?status=${filter}`;
      const res = await api.get(`/api/v1/alerts/${q}&limit=200`);
      setAlerts(res.data.alerts);
    } catch {
      toast.error("Failed to load alerts");
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => { load(); }, [load]);

  async function acknowledge(id: number) {
    try {
      await api.post(`/api/v1/alerts/${id}/acknowledge`);
      toast.success("Alert acknowledged");
      load();
    } catch {
      toast.error("Failed to acknowledge alert");
    }
  }

  async function dismiss(id: number) {
    try {
      await api.delete(`/api/v1/alerts/${id}`);
      toast.success("Alert dismissed");
      load();
    } catch {
      toast.error("Failed to dismiss alert");
    }
  }

  const counts = {
    ACTIVE:       alerts.filter((a) => a.status === "ACTIVE").length,
    ACKNOWLEDGED: alerts.filter((a) => a.status === "ACKNOWLEDGED").length,
    RESOLVED:     alerts.filter((a) => a.status === "RESOLVED").length,
  };

  const FILTERS: StatusFilter[] = ["ACTIVE", "ACKNOWLEDGED", "RESOLVED", "ALL"];

  return (
    <div className="space-y-4">
      {/* Summary cards */}
      <div className="grid grid-cols-3 gap-3">
        {(["ACTIVE", "ACKNOWLEDGED", "RESOLVED"] as const).map((s) => {
          const colorMap = {
            ACTIVE:       "text-error bg-error/8 border-error/15",
            ACKNOWLEDGED: "text-warning bg-warning/8 border-warning/15",
            RESOLVED:     "text-success bg-success/8 border-success/15",
          };
          return (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={`rounded-xl border p-4 text-left transition-all
                ${filter === s ? colorMap[s] : "bg-surface border-neutral-medium hover:bg-surface-hover"}`}
            >
              <p className={`text-2xl font-bold ${filter === s ? "" : "text-secondary"}`}>
                {filter === "ALL" || filter === s ? counts[s] : counts[s]}
              </p>
              <p className={`text-xs mt-1 ${filter === s ? "" : "text-secondary-light"}`}>{s.charAt(0) + s.slice(1).toLowerCase()}</p>
            </button>
          );
        })}
      </div>

      {/* Filter + refresh */}
      <div className="flex items-center gap-2">
        <div className="flex gap-1 rounded-lg border border-neutral-medium p-0.5 bg-surface">
          {FILTERS.map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors
                ${filter === f ? "bg-primary text-white" : "text-secondary-light hover:text-secondary"}`}
            >
              {f === "ALL" ? "All" : f.charAt(0) + f.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
        <button onClick={load} className="ml-auto p-1.5 rounded-lg text-secondary-light hover:text-secondary hover:bg-surface-hover transition-colors">
          <IconRefresh size={16} />
        </button>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-neutral-medium overflow-hidden bg-surface">
        {loading ? (
          <div className="divide-y divide-neutral-medium">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 px-4 py-3">
                <div className="skeleton h-4 w-32" />
                <div className="skeleton h-4 w-16" />
                <div className="skeleton h-5 w-20 rounded-full" />
                <div className="skeleton h-4 w-16 ml-auto" />
              </div>
            ))}
          </div>
        ) : alerts.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-32 gap-2 text-secondary-light">
            <IconBell size={24} className="opacity-40" />
            <p className="text-sm">No alerts</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-medium bg-neutral-light/40">
                <th className="px-4 py-2.5 text-left text-xs font-medium text-secondary-light">Service</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-secondary-light">Type</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-secondary-light">Status</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-secondary-light">Fired</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-secondary-light">Acknowledged by</th>
                <th className="px-4 py-2.5 text-right text-xs font-medium text-secondary-light">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-medium">
              {alerts.map((a) => (
                <tr key={a.id} className="hover:bg-surface-hover transition-colors">
                  <td className="px-4 py-3 font-medium text-secondary">{a.service_name}</td>
                  <td className="px-4 py-3"><TypeBadge type={a.type} /></td>
                  <td className="px-4 py-3"><StatusBadge status={a.status} /></td>
                  <td className="px-4 py-3 text-secondary-light" title={fmtDate(a.created_at)}>{relTime(a.created_at)}</td>
                  <td className="px-4 py-3 text-secondary-light text-xs">
                    {a.acknowledged_by
                      ? <span>{a.acknowledged_by} <span className="opacity-60">· {relTime(a.acknowledged_at!)}</span></span>
                      : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      {a.status === "ACTIVE" && (
                        <button
                          onClick={() => acknowledge(a.id)}
                          title="Acknowledge"
                          className="p-1.5 rounded-lg text-secondary-light hover:text-warning hover:bg-warning/10 transition-colors"
                        >
                          <IconCheck size={15} />
                        </button>
                      )}
                      <button
                        onClick={() => dismiss(a.id)}
                        title="Dismiss"
                        className="p-1.5 rounded-lg text-secondary-light hover:text-error hover:bg-error/10 transition-colors"
                      >
                        <IconTrash size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

/* ================================================================
   ALERT RULES TAB
   ================================================================ */
function AlertRules({ services }: { services: Service[] }) {
  const [rules, setRules] = useState<AlertRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    service_id: "",
    min_consecutive_failures: 1,
    min_recovery_checks: 1,
    notify_down: true,
    notify_degraded: false,
    notify_recovery: true,
  });
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const res = await api.get("/api/v1/alerts/rules/");
      setRules(res.data.rules);
    } catch {
      toast.error("Failed to load rules");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post("/api/v1/alerts/rules/", {
        service_id: form.service_id ? parseInt(form.service_id) : null,
        min_consecutive_failures: form.min_consecutive_failures,
        min_recovery_checks: form.min_recovery_checks,
        notify_down: form.notify_down,
        notify_degraded: form.notify_degraded,
        notify_recovery: form.notify_recovery,
      });
      toast.success("Rule created");
      setShowForm(false);
      setForm({ service_id: "", min_consecutive_failures: 1, min_recovery_checks: 1, notify_down: true, notify_degraded: false, notify_recovery: true });
      load();
    } catch {
      toast.error("Failed to create rule");
    } finally {
      setSaving(false);
    }
  }

  async function toggleEnabled(rule: AlertRule) {
    try {
      await api.put(`/api/v1/alerts/rules/${rule.id}`, { enabled: !rule.enabled });
      load();
    } catch {
      toast.error("Failed to update rule");
    }
  }

  async function deleteRule(id: number) {
    try {
      await api.delete(`/api/v1/alerts/rules/${id}`);
      toast.success("Rule deleted");
      load();
    } catch {
      toast.error("Failed to delete rule");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-secondary-light">
          Rules control when alerts fire. Service-level rules override global rules.
        </p>
        <button
          onClick={() => setShowForm((p) => !p)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary/90 transition-colors"
        >
          <IconPlus size={15} />
          New Rule
        </button>
      </div>

      {showForm && (
        <form onSubmit={create} className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-3">
          <p className="text-sm font-medium text-secondary">New Alert Rule</p>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-xs text-secondary-light mb-1 block">Service (empty = global)</label>
              <select
                value={form.service_id}
                onChange={(e) => setForm((p) => ({ ...p, service_id: e.target.value }))}
                className="w-full rounded-lg border border-neutral-medium bg-surface text-secondary text-sm px-3 py-1.5"
              >
                <option value="">— Global (all services) —</option>
                {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-secondary-light mb-1 block">
                Min failures to alert
                <span className="ml-1 text-secondary-light/60">(flap ↓)</span>
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={form.min_consecutive_failures}
                onChange={(e) => setForm((p) => ({ ...p, min_consecutive_failures: parseInt(e.target.value) || 1 }))}
                className="w-full rounded-lg border border-neutral-medium bg-surface text-secondary text-sm px-3 py-1.5"
              />
            </div>
            <div>
              <label className="text-xs text-secondary-light mb-1 block">
                Min UP checks for recovery
                <span className="ml-1 text-secondary-light/60">(flap ↑)</span>
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={form.min_recovery_checks}
                onChange={(e) => setForm((p) => ({ ...p, min_recovery_checks: parseInt(e.target.value) || 1 }))}
                className="w-full rounded-lg border border-neutral-medium bg-surface text-secondary text-sm px-3 py-1.5"
              />
            </div>
          </div>
          <div className="flex items-center gap-6">
            {(["notify_down", "notify_degraded", "notify_recovery"] as const).map((k) => (
              <label key={k} className="flex items-center gap-2 text-sm text-secondary cursor-pointer">
                <input
                  type="checkbox"
                  checked={form[k]}
                  onChange={(e) => setForm((p) => ({ ...p, [k]: e.target.checked }))}
                  className="rounded"
                />
                {k === "notify_down" ? "Alert on DOWN" : k === "notify_degraded" ? "Alert on DEGRADED" : "Alert on recovery"}
              </label>
            ))}
          </div>
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setShowForm(false)}
              className="px-3 py-1.5 rounded-lg text-secondary-light text-sm hover:bg-surface-hover transition-colors">
              Cancel
            </button>
            <button type="submit" disabled={saving}
              className="px-3 py-1.5 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-60">
              {saving ? "Saving…" : "Create"}
            </button>
          </div>
        </form>
      )}

      <div className="rounded-xl border border-neutral-medium overflow-hidden bg-surface">
        {loading ? (
          <div className="flex items-center justify-center h-24 text-secondary-light text-sm">Loading...</div>
        ) : rules.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-24 gap-2 text-secondary-light">
            <IconVolume3 size={24} className="opacity-40" />
            <p className="text-sm">No rules — alerts fire on every status change</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-medium bg-neutral-light/40">
                <th className="px-4 py-2.5 text-left text-xs font-medium text-secondary-light">Scope</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-secondary-light">Failures</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-secondary-light">Recovery</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-secondary-light">Notify</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-secondary-light">Enabled</th>
                <th className="px-4 py-2.5 text-right text-xs font-medium text-secondary-light">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-medium">
              {rules.map((r) => (
                <tr key={r.id} className={`hover:bg-surface-hover transition-colors ${!r.enabled ? "opacity-50" : ""}`}>
                  <td className="px-4 py-3 font-medium text-secondary">
                    {r.service_name ?? <span className="italic text-secondary-light">Global</span>}
                  </td>
                  <td className="px-4 py-3 text-secondary">{r.min_consecutive_failures}×</td>
                  <td className="px-4 py-3 text-secondary">{r.min_recovery_checks}×</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1.5">
                      {r.notify_down     && <span className="text-xs px-1.5 py-0.5 rounded bg-error/10 text-error border border-error/15">DOWN</span>}
                      {r.notify_degraded && <span className="text-xs px-1.5 py-0.5 rounded bg-warning/10 text-warning border border-warning/15">DEGRADED</span>}
                      {r.notify_recovery && <span className="text-xs px-1.5 py-0.5 rounded bg-success/10 text-success border border-success/15">RECOVERY</span>}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <button onClick={() => toggleEnabled(r)}
                      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors
                        ${r.enabled ? "bg-primary" : "bg-neutral-medium"}`}>
                      <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform
                        ${r.enabled ? "translate-x-4.5" : "translate-x-0.5"}`} />
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => deleteRule(r.id)}
                      className="p-1.5 rounded-lg text-secondary-light hover:text-error hover:bg-error/10 transition-colors">
                      <IconTrash size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

/* ================================================================
   SILENCES TAB
   ================================================================ */
function SilenceTable({
  silences,
  onDelete,
  emptyMessage,
}: {
  silences: Silence[];
  onDelete: (id: number) => void;
  emptyMessage: string;
}) {
  if (silences.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-20 gap-1.5 text-secondary-light">
        <IconShieldOff size={20} className="opacity-40" />
        <p className="text-sm">{emptyMessage}</p>
      </div>
    );
  }
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-neutral-medium bg-neutral-light/40">
          <th className="px-4 py-2.5 text-left text-xs font-medium text-secondary-light">Scope</th>
          <th className="px-4 py-2.5 text-left text-xs font-medium text-secondary-light">Reason</th>
          <th className="px-4 py-2.5 text-left text-xs font-medium text-secondary-light">Starts</th>
          <th className="px-4 py-2.5 text-left text-xs font-medium text-secondary-light">Ends</th>
          <th className="px-4 py-2.5 text-left text-xs font-medium text-secondary-light">Created by</th>
          <th className="px-4 py-2.5 text-right text-xs font-medium text-secondary-light">Actions</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-neutral-medium">
        {silences.map((s) => (
          <tr key={s.id} className="hover:bg-surface-hover transition-colors">
            <td className="px-4 py-3 font-medium text-secondary">
              {s.service_name ?? <span className="italic text-secondary-light">Global</span>}
            </td>
            <td className="px-4 py-3 text-secondary-light">{s.reason ?? "—"}</td>
            <td className="px-4 py-3 text-secondary-light text-xs">{fmtDate(s.starts_at)}</td>
            <td className="px-4 py-3 text-secondary-light text-xs">
              {s.ends_at ? fmtDate(s.ends_at) : <span className="italic">Indefinite</span>}
            </td>
            <td className="px-4 py-3 text-secondary-light">{s.created_by ?? "—"}</td>
            <td className="px-4 py-3 text-right">
              <button
                onClick={() => onDelete(s.id)}
                className="p-1.5 rounded-lg text-secondary-light hover:text-error hover:bg-error/10 transition-colors"
                title="Remove silence"
              >
                <IconX size={15} />
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Silences({ services }: { services: Service[] }) {
  const [silences, setSilences] = useState<Silence[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [form, setForm] = useState({ service_id: "", ends_at: "", reason: "" });
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const res = await api.get("/api/v1/alerts/silences/");
      setSilences(res.data.silences);
    } catch {
      toast.error("Failed to load silences");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post("/api/v1/alerts/silences/", {
        service_id: form.service_id ? parseInt(form.service_id) : null,
        ends_at: form.ends_at || null,
        reason: form.reason || null,
      });
      toast.success("Silence created");
      setShowForm(false);
      setForm({ service_id: "", ends_at: "", reason: "" });
      load();
    } catch {
      toast.error("Failed to create silence");
    } finally {
      setSaving(false);
    }
  }

  async function deleteSilence(id: number) {
    try {
      await api.delete(`/api/v1/alerts/silences/${id}`);
      toast.success("Silence removed");
      load();
    } catch {
      toast.error("Failed to remove silence");
    }
  }

  const active   = silences.filter((s) => s.is_active);
  const expired  = silences.filter((s) => !s.is_active);
  const nowISO   = new Date(Date.now() + 60000).toISOString().slice(0, 16);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-secondary-light">
          Silences suppress alert notifications for a service or globally during a time window.
        </p>
        <button
          onClick={() => setShowForm((p) => !p)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary/90 transition-colors flex-shrink-0"
        >
          <IconPlus size={15} />
          New Silence
        </button>
      </div>

      {/* Create form */}
      {showForm && (
        <form onSubmit={create} className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-3">
          <p className="text-sm font-medium text-secondary">New Silence</p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-secondary-light mb-1 block">Service (empty = global)</label>
              <select
                value={form.service_id}
                onChange={(e) => setForm((p) => ({ ...p, service_id: e.target.value }))}
                className="w-full rounded-lg border border-neutral-medium bg-surface text-secondary text-sm px-3 py-1.5"
              >
                <option value="">— All services —</option>
                {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-secondary-light mb-1 block">End time (empty = indefinite)</label>
              <input
                type="datetime-local"
                min={nowISO}
                value={form.ends_at}
                onChange={(e) => setForm((p) => ({ ...p, ends_at: e.target.value }))}
                className="w-full rounded-lg border border-neutral-medium bg-surface text-secondary text-sm px-3 py-1.5"
              />
            </div>
          </div>
          <div>
            <label className="text-xs text-secondary-light mb-1 block">Reason</label>
            <input
              type="text"
              placeholder="e.g. Planned maintenance"
              value={form.reason}
              onChange={(e) => setForm((p) => ({ ...p, reason: e.target.value }))}
              className="w-full rounded-lg border border-neutral-medium bg-surface text-secondary text-sm px-3 py-1.5"
            />
          </div>
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setShowForm(false)}
              className="px-3 py-1.5 rounded-lg text-secondary-light text-sm hover:bg-surface-hover transition-colors">
              Cancel
            </button>
            <button type="submit" disabled={saving}
              className="px-3 py-1.5 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-60">
              {saving ? "Saving…" : "Create"}
            </button>
          </div>
        </form>
      )}

      {/* Active silences */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-xs font-semibold text-secondary uppercase tracking-wide">
            Active silences
            {active.length > 0 && (
              <span className="ml-2 px-1.5 py-0.5 rounded-full bg-warning/15 text-warning text-[10px] font-bold">
                {active.length}
              </span>
            )}
          </h3>
          <button onClick={load} className="p-1 rounded-lg text-secondary-light hover:text-secondary hover:bg-surface-hover transition-colors">
            <IconRefresh size={14} />
          </button>
        </div>
        <div className="rounded-xl border border-neutral-medium overflow-hidden bg-surface">
          {loading ? (
            <div className="flex items-center justify-center h-20 text-secondary-light text-sm">Loading...</div>
          ) : (
            <SilenceTable silences={active} onDelete={deleteSilence} emptyMessage="No active silences" />
          )}
        </div>
      </div>

      {/* Silence history (expired) */}
      <div>
        <button
          onClick={() => setHistoryOpen((p) => !p)}
          className="flex items-center gap-2 w-full text-left mb-2 group"
        >
          <IconHistory size={14} className="text-secondary-light" />
          <h3 className="text-xs font-semibold text-secondary uppercase tracking-wide flex-1">
            Silence history
            {expired.length > 0 && (
              <span className="ml-2 px-1.5 py-0.5 rounded-full bg-neutral-medium text-secondary-light text-[10px] font-bold">
                {expired.length}
              </span>
            )}
          </h3>
          {historyOpen
            ? <IconChevronUp size={14} className="text-secondary-light group-hover:text-secondary transition-colors" />
            : <IconChevronDown size={14} className="text-secondary-light group-hover:text-secondary transition-colors" />}
        </button>

        {historyOpen && (
          <div className="rounded-xl border border-neutral-medium overflow-hidden bg-surface opacity-80">
            <SilenceTable silences={expired} onDelete={deleteSilence} emptyMessage="No expired silences" />
          </div>
        )}
      </div>
    </div>
  );
}

/* ================================================================
   MAIN PAGE
   ================================================================ */
export default function AlertCenter() {
  const [tab, setTab] = useState<Tab>("history");
  const [services, setServices] = useState<Service[]>([]);

  useEffect(() => {
    api.get("/api/v1/services/?page_size=500").then((res) => {
      setServices((res.data.services as any[]).map((s: any) => ({ id: s.id, name: s.name })));
    }).catch(() => {});
  }, []);

  return (
    <div className="space-y-4">
      {/* Page header */}
      <div className="flex items-center gap-3">
        <div className="p-2 rounded-xl bg-warning/10 text-warning">
          <IconBell size={20} />
        </div>
        <div>
          <h1 className="text-xl font-semibold text-secondary">Alert Center</h1>
          <p className="text-sm text-secondary-light">Manage alerts, silences, and notification rules</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="rounded-xl border border-neutral-medium bg-surface p-4 lg:p-6">
        <TabBar active={tab} onChange={setTab} />
        {tab === "history"  && <AlertHistory />}
        {tab === "rules"    && <AlertRules services={services} />}
        {tab === "silences" && <Silences services={services} />}
      </div>
    </div>
  );
}
