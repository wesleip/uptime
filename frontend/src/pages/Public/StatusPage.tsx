import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import {
  IconLock,
  IconRss,
  IconChevronDown,
  IconChevronUp,
  IconAlertTriangle,
  IconCircleCheck,
  IconServer,
} from "@tabler/icons-react";
import api from "../../services/api";

// ── Types ─────────────────────────────────────────────────────────────────────

interface ServiceStatus {
  id: number;
  name: string;
  url: string;
  status: string;
  latency: number | null;
  lastCheck: string | null;
  ssl_days: number | null;
  domain_days: number | null;
  tags: string[];
  monitor_type: string;
  uptime_history: (number | null)[];
  overall_uptime: number | null;
}

interface IncidentUpdate {
  timestamp?: string;
  created_at?: string;
  message: string;
  status?: string;
}

interface Incident {
  id: number;
  service_id: number;
  service_name: string;
  title: string;
  status: string;
  created_at: string;
  updates: IncidentUpdate[];
}

interface PastIncident {
  id: number;
  service_id: number;
  service_name: string;
  title: string;
  created_at: string;
  resolved_at: string;
  duration_min: number | null;
  updates: IncidentUpdate[];
}

interface ScheduledMaintenance {
  id: number;
  service_id: number;
  service_name: string;
  title: string;
  start_at: string;
  end_at: string;
  reason: string;
  active: boolean;
}

interface PastMaintenance {
  id: number;
  service_id: number;
  service_name: string;
  title: string;
  start_at: string;
  end_at: string;
  reason: string;
  duration_min: number;
}

interface PageData {
  title: string;
  description: string;
  logo_url?: string | null;
  primary_color?: string | null;
  services: ServiceStatus[];
  active_incidents: Incident[];
  past_incidents: PastIncident[];
  scheduled_maintenance: ScheduledMaintenance[];
  past_maintenance: PastMaintenance[];
  generated_at: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function updateTimestamp(u: IncidentUpdate): string {
  return u.timestamp ?? u.created_at ?? "";
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function fmtDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short",
  });
}

function fmtDuration(min: number | null): string {
  if (min === null) return "";
  if (min < 60) return `${min}m`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function barColor(uptime: number | null): string {
  if (uptime === null) return "bg-neutral-medium/40";
  if (uptime >= 99) return "bg-success";
  if (uptime >= 95) return "bg-success/60";
  if (uptime >= 80) return "bg-warning";
  return "bg-error";
}

// ── Status metadata ───────────────────────────────────────────────────────────

const STATUS_META: Record<string, { label: string; dot: string; badge: string }> = {
  UP:          { label: "Operational",  dot: "bg-success animate-pulse",                         badge: "bg-success/10 text-success" },
  DOWN:        { label: "Outage",       dot: "bg-error",                                         badge: "bg-error/10 text-error" },
  DEGRADED:    { label: "Degraded",     dot: "bg-warning animate-pulse [animation-duration:2s]", badge: "bg-warning/10 text-warning" },
  PAUSED:      { label: "Paused",       dot: "bg-neutral-medium",                                badge: "bg-neutral-light text-secondary-light" },
  MAINTENANCE: { label: "Maintenance",  dot: "bg-blue-400",                                      badge: "bg-blue-500/15 text-blue-500" },
};

// ── UptimeBars ────────────────────────────────────────────────────────────────

function UptimeBars({ history }: { history: (number | null)[] }) {
  const [tooltip, setTooltip] = useState<{ idx: number; x: number; y: number } | null>(null);

  const dates = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 90 }, (_, i) => {
      const d = new Date(now);
      d.setDate(d.getDate() - (89 - i));
      return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    });
  }, []);

  return (
    <div className="relative">
      <div className="flex gap-px">
        {history.map((v, i) => (
          <div
            key={i}
            className={`flex-1 h-5 rounded-[2px] cursor-default transition-opacity hover:opacity-60 ${barColor(v)}`}
            onMouseEnter={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              setTooltip({ idx: i, x: rect.left + rect.width / 2, y: rect.top });
            }}
            onMouseLeave={() => setTooltip(null)}
          />
        ))}
      </div>

      {tooltip !== null && (
        <div
          className="fixed z-50 pointer-events-none"
          style={{ left: tooltip.x, top: tooltip.y - 8, transform: "translate(-50%, -100%)" }}
        >
          <div className="px-2.5 py-1.5 bg-surface border border-neutral-medium rounded-lg text-xs shadow-lg whitespace-nowrap">
            <p className="font-medium text-secondary">{dates[tooltip.idx]}</p>
            <p className="text-secondary-light">
              {history[tooltip.idx] !== null ? `${history[tooltip.idx]}% uptime` : "No data"}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

// ── IncidentCard (active) ─────────────────────────────────────────────────────

const INCIDENT_STATUS_BADGE: Record<string, string> = {
  INVESTIGATING: "bg-error/10 text-error border border-error/20",
  IDENTIFIED:    "bg-warning/10 text-warning border border-warning/20",
  MONITORING:    "bg-blue-500/10 text-blue-500 border border-blue-500/20",
  RESOLVED:      "bg-success/10 text-success border border-success/20",
};

function IncidentCard({ incident }: { incident: Incident }) {
  const [expanded, setExpanded] = useState(false);
  const badgeCls = INCIDENT_STATUS_BADGE[incident.status] ?? "bg-neutral-light text-secondary-light border border-neutral-medium";

  return (
    <div className="bg-error/5 border border-error/20 rounded-xl p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold uppercase tracking-wide ${badgeCls}`}>
              {incident.status}
            </span>
            <span className="text-xs text-secondary-light">{incident.service_name}</span>
          </div>
          <p className="text-sm font-medium text-secondary">{incident.title}</p>
          <p className="text-xs text-secondary-light mt-0.5">{timeAgo(incident.created_at)}</p>
        </div>
        {incident.updates.length > 0 && (
          <button
            onClick={() => setExpanded((v) => !v)}
            className="flex-shrink-0 flex items-center gap-1 text-xs text-secondary-light hover:text-secondary transition-colors"
          >
            {expanded ? (
              <>Hide <IconChevronUp size={12} stroke={2} /></>
            ) : (
              <>{incident.updates.length} update{incident.updates.length !== 1 ? "s" : ""} <IconChevronDown size={12} stroke={2} /></>
            )}
          </button>
        )}
      </div>

      {expanded && (
        <div className="mt-3 pt-3 border-t border-error/15 space-y-3">
          {[...incident.updates].reverse().map((u, i) => (
            <div key={i}>
              <p className="text-[10px] text-secondary-light">{new Date(updateTimestamp(u)).toUTCString()}</p>
              <p className="text-xs text-secondary mt-0.5">{u.message}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── ServiceRow ────────────────────────────────────────────────────────────────

function ServiceRow({ svc }: { svc: ServiceStatus }) {
  const meta = STATUS_META[svc.status] ?? STATUS_META.PAUSED;

  return (
    <div className="px-5 py-4 border-b border-neutral-medium last:border-b-0">
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className={`w-2 h-2 rounded-full flex-shrink-0 ${meta.dot}`} />
          <p className="text-sm font-medium text-secondary truncate">{svc.name}</p>
          {svc.ssl_days !== null && svc.ssl_days <= 30 && (
            <span className={`flex-shrink-0 text-[10px] px-1.5 py-0.5 rounded font-medium ${
              svc.ssl_days <= 7 ? "bg-error/15 text-error" : "bg-warning/15 text-warning"
            }`}>
              SSL {svc.ssl_days}d
            </span>
          )}
          {svc.domain_days !== null && svc.domain_days <= 30 && (
            <span className={`flex-shrink-0 text-[10px] px-1.5 py-0.5 rounded font-medium ${
              svc.domain_days <= 7 ? "bg-error/15 text-error" : "bg-warning/15 text-warning"
            }`}>
              Domain {svc.domain_days}d
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {svc.latency !== null && (
            <span className="text-xs text-secondary-light tabular-nums">{Math.round(svc.latency)}ms</span>
          )}
          <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${meta.badge}`}>
            {meta.label}
          </span>
        </div>
      </div>

      <UptimeBars history={svc.uptime_history} />

      <div className="flex items-center justify-between mt-1.5">
        <span className="text-[10px] text-secondary-light">90 days ago</span>
        <span className="text-[10px] text-secondary-light">
          {svc.overall_uptime !== null ? `${svc.overall_uptime}% uptime` : "No data"}
          {svc.lastCheck ? ` · ${timeAgo(svc.lastCheck)}` : ""}
        </span>
      </div>
    </div>
  );
}

// ── StatusBanner ──────────────────────────────────────────────────────────────

function systemSummary(services: ServiceStatus[], brandColor?: string | null) {
  if (!services.length) return null;
  const anyDown = services.some((s) => s.status === "DOWN");
  const anyDegraded = services.some((s) => s.status === "DEGRADED");
  if (anyDown)
    return { label: "Partial Outage", cls: "bg-error/10 text-error border-error/20", dot: "bg-error", style: undefined, dotStyle: undefined };
  if (anyDegraded)
    return { label: "Degraded Performance", cls: "bg-warning/10 text-warning border-warning/20", dot: "bg-warning", style: undefined, dotStyle: undefined };
  if (brandColor)
    return {
      label: "All Systems Operational",
      cls: "border",
      dot: "",
      style: { backgroundColor: `${brandColor}15`, color: brandColor, borderColor: `${brandColor}40` } as React.CSSProperties,
      dotStyle: { backgroundColor: brandColor } as React.CSSProperties,
    };
  return { label: "All Systems Operational", cls: "bg-success/10 text-success border-success/20", dot: "bg-success animate-pulse", style: undefined, dotStyle: undefined };
}

// ── PastIncidentRow ───────────────────────────────────────────────────────────

function PastIncidentRow({ incident }: { incident: PastIncident }) {
  const [expanded, setExpanded] = useState(false);
  const hasUpdates = incident.updates.length > 0;

  return (
    <div className="border-b border-neutral-medium last:border-b-0">
      <div
        className={`px-4 py-3 flex items-start justify-between gap-3 transition-colors ${
          hasUpdates ? "cursor-pointer hover:bg-neutral-light/40" : ""
        }`}
        onClick={() => hasUpdates && setExpanded((v) => !v)}
      >
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <IconCircleCheck size={14} className="text-success flex-shrink-0 mt-0.5" stroke={1.5} />
          <div className="min-w-0">
            <p className="text-sm font-medium text-secondary truncate">{incident.title}</p>
            <div className="flex items-center gap-2 flex-wrap mt-0.5">
              <span className="text-xs text-secondary-light">{incident.service_name}</span>
              {incident.duration_min !== null && (
                <span className="text-xs text-secondary-light">· lasted {fmtDuration(incident.duration_min)}</span>
              )}
              <span className="text-[10px] px-1.5 py-0.5 rounded-full font-semibold bg-success/10 text-success">
                RESOLVED
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <span className="text-xs text-secondary-light whitespace-nowrap">
            {new Date(incident.resolved_at).toLocaleTimeString("en-US", {
              hour: "2-digit", minute: "2-digit", timeZoneName: "short",
            })}
          </span>
          {hasUpdates && (
            expanded
              ? <IconChevronUp size={13} className="text-secondary-light" stroke={2} />
              : <IconChevronDown size={13} className="text-secondary-light" stroke={2} />
          )}
        </div>
      </div>

      {expanded && hasUpdates && (
        <div className="px-4 pb-3 pt-0 border-t border-neutral-medium space-y-2 bg-neutral-light/30">
          {[...incident.updates].reverse().map((u, i) => (
            <div key={i} className="text-xs pt-2">
              <p className="text-secondary-light">{fmtDateTime(updateTimestamp(u))}</p>
              <p className="text-secondary mt-0.5">{u.message}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── IncidentHistorySection ────────────────────────────────────────────────────

const HISTORY_DAYS = 14;

function formatDayLabel(dateStr: string): string {
  const [year, month, day] = dateStr.split("-").map(Number);
  const d = new Date(year, month - 1, day);
  const today = new Date();
  const todayStr = today.toISOString().split("T")[0];
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const yesterdayStr = yesterday.toISOString().split("T")[0];

  if (dateStr === todayStr) return "Today";
  if (dateStr === yesterdayStr) return "Yesterday";
  return d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

function IncidentHistorySection({ incidents }: { incidents: PastIncident[] }) {
  const days = useMemo(() => {
    const byDate = new Map<string, PastIncident[]>();
    for (const inc of incidents) {
      const date = inc.resolved_at.split("T")[0];
      if (!byDate.has(date)) byDate.set(date, []);
      byDate.get(date)!.push(inc);
    }

    const result: { dateStr: string; label: string; incidents: PastIncident[] }[] = [];
    const now = new Date();
    for (let i = 0; i < HISTORY_DAYS; i++) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const dateStr = d.toISOString().split("T")[0];
      result.push({ dateStr, label: formatDayLabel(dateStr), incidents: byDate.get(dateStr) ?? [] });
    }

    const coveredDates = new Set(result.map((r) => r.dateStr));
    const older: PastIncident[] = incidents.filter(
      (inc) => !coveredDates.has(inc.resolved_at.split("T")[0])
    );
    if (older.length > 0) {
      const olderByDate = new Map<string, PastIncident[]>();
      for (const inc of older) {
        const date = inc.resolved_at.split("T")[0];
        if (!olderByDate.has(date)) olderByDate.set(date, []);
        olderByDate.get(date)!.push(inc);
      }
      Array.from(olderByDate.entries())
        .sort(([a], [b]) => b.localeCompare(a))
        .forEach(([dateStr, incs]) => {
          result.push({ dateStr, label: formatDayLabel(dateStr), incidents: incs });
        });
    }

    return result;
  }, [incidents]);

  return (
    <div className="space-y-4">
      {days.map(({ dateStr, label, incidents: dayIncs }) => (
        <div key={dateStr}>
          <p className="text-xs font-semibold text-secondary-light mb-1.5 px-0.5">{label}</p>
          {dayIncs.length === 0 ? (
            <p className="text-xs text-secondary-light/50 px-1">No incidents reported.</p>
          ) : (
            <div className="bg-surface border border-neutral-medium rounded-xl overflow-hidden">
              {dayIncs.map((inc) => <PastIncidentRow key={inc.id} incident={inc} />)}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

// ── UptimeLegend ──────────────────────────────────────────────────────────────

function UptimeLegend() {
  return (
    <div className="flex items-center gap-3 flex-wrap justify-center">
      {[
        { color: "bg-success",          label: "100%" },
        { color: "bg-success/60",       label: "≥ 95%" },
        { color: "bg-warning",          label: "≥ 80%" },
        { color: "bg-error",            label: "< 80%" },
        { color: "bg-neutral-medium/40",label: "No data" },
      ].map(({ color, label }) => (
        <div key={label} className="flex items-center gap-1.5">
          <span className={`w-3 h-3 rounded-[2px] ${color}`} />
          <span className="text-[10px] text-secondary-light">{label}</span>
        </div>
      ))}
    </div>
  );
}

// ── PastMaintenanceSection ────────────────────────────────────────────────────

function PastMaintenanceSection({ items }: { items: PastMaintenance[] }) {
  const days = useMemo(() => {
    const byDate = new Map<string, PastMaintenance[]>();
    for (const w of items) {
      const date = w.end_at.split("T")[0];
      if (!byDate.has(date)) byDate.set(date, []);
      byDate.get(date)!.push(w);
    }

    const result: { dateStr: string; label: string; items: PastMaintenance[] }[] = [];
    const now = new Date();
    for (let i = 0; i < 14; i++) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const dateStr = d.toISOString().split("T")[0];
      result.push({ dateStr, label: formatDayLabel(dateStr), items: byDate.get(dateStr) ?? [] });
    }
    return result;
  }, [items]);

  return (
    <div className="space-y-4">
      {days.map(({ dateStr, label, items: dayItems }) => (
        <div key={dateStr}>
          <p className="text-xs font-semibold text-secondary-light mb-1.5 px-0.5">{label}</p>
          {dayItems.length === 0 ? (
            <p className="text-xs text-secondary-light/50 px-1">No maintenance.</p>
          ) : (
            <div className="bg-surface border border-neutral-medium rounded-xl overflow-hidden">
              {dayItems.map((w) => (
                <div key={w.id} className="px-4 py-3 border-b border-neutral-medium last:border-b-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-blue-400/60 flex-shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-secondary truncate">{w.title}</p>
                        <div className="flex items-center gap-2 flex-wrap mt-0.5">
                          <span className="text-xs text-secondary-light">{w.service_name}</span>
                          <span className="text-xs text-secondary-light">· lasted {fmtDuration(w.duration_min)}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full font-semibold bg-blue-500/10 text-blue-400">
                            COMPLETED
                          </span>
                        </div>
                        {w.reason && <p className="text-xs text-secondary-light/70 mt-1">{w.reason}</p>}
                      </div>
                    </div>
                    <span className="text-xs text-secondary-light whitespace-nowrap flex-shrink-0">
                      {new Date(w.end_at).toLocaleTimeString("en-US", {
                        hour: "2-digit", minute: "2-digit", timeZoneName: "short",
                      })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

// ── SubscribeForm ─────────────────────────────────────────────────────────────

function SubscribeForm({ slug }: { slug: string }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setState("loading");
    try {
      await api.post(`/api/v1/public/status/${slug}/subscribe`, { email });
      setState("success");
      setMessage("Check your email to confirm your subscription.");
      setEmail("");
    } catch {
      setState("error");
      setMessage("Could not subscribe. Please try again later.");
    }
  }

  return (
    <div className="border border-neutral-medium rounded-xl p-5 text-center space-y-3 bg-surface">
      <p className="text-sm font-semibold text-secondary">Get notified about incidents</p>
      <p className="text-xs text-secondary-light">
        Subscribe to receive email alerts when services on this page go down or recover.
      </p>
      {state === "success" ? (
        <div className="flex items-center justify-center gap-2 text-sm text-success">
          <IconCircleCheck size={15} stroke={1.5} />
          {message}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex gap-2 justify-center flex-wrap">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="your@email.com"
            required
            className="border border-neutral-medium rounded-lg px-3 py-2 text-sm bg-neutral-light text-secondary placeholder:text-secondary-light w-56 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/30 transition"
          />
          <button
            type="submit"
            disabled={state === "loading"}
            className="px-4 py-2 rounded-lg text-sm bg-primary hover:bg-primary-dark text-white disabled:opacity-50 transition-colors"
          >
            {state === "loading" ? "…" : "Subscribe"}
          </button>
        </form>
      )}
      {state === "error" && (
        <p className="text-xs text-error">{message}</p>
      )}
    </div>
  );
}

// ── Skeleton ──────────────────────────────────────────────────────────────────

function LoadingSkeleton() {
  return (
    <div className="min-h-screen bg-background px-4 py-12">
      <div className="max-w-2xl mx-auto space-y-8">
        <div className="text-center space-y-3">
          <div className="skeleton h-8 w-48 mx-auto rounded-lg" />
          <div className="skeleton h-4 w-72 mx-auto rounded" />
          <div className="skeleton h-10 w-56 mx-auto rounded-full" />
        </div>
        <div className="bg-surface border border-neutral-medium rounded-xl overflow-hidden">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="px-5 py-4 border-b border-neutral-medium last:border-b-0 space-y-3">
              <div className="flex items-center justify-between">
                <div className="skeleton h-4 w-40 rounded" />
                <div className="skeleton h-5 w-24 rounded-full" />
              </div>
              <div className="skeleton h-5 w-full rounded-[2px]" />
              <div className="flex justify-between">
                <div className="skeleton h-3 w-16 rounded" />
                <div className="skeleton h-3 w-24 rounded" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────

export default function StatusPage() {
  const { slug } = useParams<{ slug?: string }>();
  const [data, setData] = useState<PageData | null>(null);
  const [error, setError] = useState(false);
  const [, setTick] = useState(0);
  const [passwordRequired, setPasswordRequired] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState(false);
  const [submittedPassword, setSubmittedPassword] = useState<string | null>(null);

  const baseUrl = slug
    ? `/api/v1/public/status/${slug}`
    : `/api/v1/public/by-domain/${window.location.hostname}`;
  const apiUrl = submittedPassword != null
    ? `${baseUrl}?p=${encodeURIComponent(submittedPassword)}`
    : baseUrl;

  useEffect(() => {
    document.body.style.overflow = "auto";
    return () => { document.body.style.overflow = ""; };
  }, []);

  useEffect(() => {
    const fetchData = () => {
      api
        .get(apiUrl)
        .then((r) => { setData(r.data); setPasswordRequired(false); setPasswordError(false); })
        .catch((err) => {
          const status = err?.response?.status;
          if (status === 401) { setPasswordRequired(true); }
          else if (status === 403) { setPasswordError(true); setSubmittedPassword(null); }
          else { setError(true); }
        });
    };
    fetchData();
    const refreshId = setInterval(fetchData, 30_000);
    const tickId = setInterval(() => setTick((n) => n + 1), 15_000);
    return () => { clearInterval(refreshId); clearInterval(tickId); };
  }, [apiUrl]);

  const groups = useMemo(() => {
    if (!data) return [];
    const map = new Map<string, ServiceStatus[]>();
    for (const svc of data.services) {
      const key = svc.tags[0] ?? "";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(svc);
    }
    const tagged = Array.from(map.entries()).filter(([k]) => k !== "");
    const untagged = map.get("") ?? [];
    const result = tagged.map(([tag, svcs]) => ({ tag, services: svcs }));
    if (untagged.length) result.push({ tag: "", services: untagged });
    return result;
  }, [data]);

  const brand = data?.primary_color ?? null;
  const summary = useMemo(() => (data ? systemSummary(data.services, brand) : null), [data, brand]);

  // ── Password gate ───────────────────────────────────────────────────────────
  if (passwordRequired || passwordError)
    return (
      <div className="min-h-screen flex items-center justify-center bg-background px-4">
        <div className="w-full max-w-sm bg-surface border border-neutral-medium rounded-2xl shadow-lg p-8 space-y-5">
          <div className="text-center space-y-2">
            <div className="flex justify-center mb-1">
              <div className="p-3 rounded-2xl bg-neutral-light">
                <IconLock size={24} className="text-secondary-light" stroke={1.5} />
              </div>
            </div>
            <h1 className="text-base font-semibold text-secondary">Password required</h1>
            <p className="text-xs text-secondary-light">This status page is protected.</p>
          </div>
          {passwordError && (
            <div className="rounded-lg bg-error/8 border border-error/20 px-3 py-2">
              <p className="text-xs text-center text-error">Incorrect password. Please try again.</p>
            </div>
          )}
          <form
            onSubmit={(e) => { e.preventDefault(); setPasswordError(false); setSubmittedPassword(password); }}
            className="space-y-3"
          >
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              autoFocus
              className="w-full px-4 py-2.5 text-sm rounded-lg bg-neutral-light border border-transparent text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/30 transition"
            />
            <button
              type="submit"
              className="w-full py-2.5 text-sm rounded-lg bg-primary text-white hover:bg-primary-dark transition-colors font-medium"
            >
              Unlock
            </button>
          </form>
        </div>
      </div>
    );

  // ── Error ────────────────────────────────────────────────────────────────────
  if (error)
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-background px-4">
        <div className="p-4 rounded-2xl bg-neutral-light">
          <IconAlertTriangle size={28} className="text-secondary-light" stroke={1.5} />
        </div>
        <p className="text-sm font-medium text-secondary">Status page not found</p>
        <p className="text-xs text-secondary-light">The page you're looking for doesn't exist or has been removed.</p>
      </div>
    );

  // ── Loading ──────────────────────────────────────────────────────────────────
  if (!data) return <LoadingSkeleton />;

  const hasMultipleGroups = groups.length > 1 || (groups.length === 1 && groups[0].tag !== "");

  return (
    <div className="min-h-screen bg-background px-4 py-12">
      {brand && (
        <div className="fixed top-0 left-0 right-0 h-1 z-50" style={{ backgroundColor: brand }} />
      )}
      <div className="max-w-2xl mx-auto space-y-8">

        {/* ── Header ─────────────────────────────────────────────── */}
        <div className="text-center space-y-3">
          {data.logo_url && (
            <div className="flex justify-center mb-1">
              <img
                src={data.logo_url}
                alt={data.title}
                className="h-12 w-auto object-contain"
                onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
              />
            </div>
          )}
          <h1
            className="text-2xl font-bold"
            style={brand ? { color: brand } : undefined}
          >
            {!brand && <span className="text-secondary">{data.title}</span>}
            {brand && data.title}
          </h1>
          {data.description && (
            <p className="text-secondary-light text-sm">{data.description}</p>
          )}
          {summary && (
            <div
              className={`inline-flex items-center gap-2.5 px-5 py-2.5 rounded-full text-sm font-medium border ${summary.cls}`}
              style={summary.style}
            >
              <span className={`w-2 h-2 rounded-full ${summary.dot}`} style={summary.dotStyle} />
              {summary.label}
            </div>
          )}
          {slug && (
            <div>
              <a
                href={`/api/v1/public/status/${slug}/feed.xml`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                title="Subscribe to Atom feed"
              >
                <IconRss size={12} stroke={2} />
                Subscribe
              </a>
            </div>
          )}
        </div>

        {/* ── Scheduled maintenance ──────────────────────────────── */}
        {data.scheduled_maintenance.length > 0 && (
          <div className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-secondary-light px-0.5">
              Scheduled Maintenance
            </h2>
            <div className="bg-blue-500/5 border border-blue-500/20 rounded-xl overflow-hidden">
              {data.scheduled_maintenance.map((w, i) => (
                <div
                  key={w.id}
                  className={`px-5 py-4 flex items-start gap-3 ${
                    i !== data.scheduled_maintenance.length - 1 ? "border-b border-blue-500/10" : ""
                  }`}
                >
                  <span className={`mt-1 w-2 h-2 rounded-full flex-shrink-0 ${
                    w.active ? "bg-blue-400 animate-pulse" : "bg-blue-400/50"
                  }`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-0.5">
                      <p className="text-sm font-semibold text-secondary">{w.title}</p>
                      {w.active ? (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full font-semibold bg-blue-500/15 text-blue-500">
                          IN PROGRESS
                        </span>
                      ) : (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full font-semibold bg-blue-500/10 text-blue-400">
                          UPCOMING
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-secondary-light">
                      {w.service_name} · {fmtDateTime(w.start_at)} → {fmtDateTime(w.end_at)}
                    </p>
                    {w.reason && <p className="text-xs text-secondary mt-1.5">{w.reason}</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Active incidents ────────────────────────────────────── */}
        {data.active_incidents.length > 0 && (
          <div className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-secondary-light px-0.5">
              Active Incidents
            </h2>
            {data.active_incidents.map((inc) => (
              <IncidentCard key={inc.id} incident={inc} />
            ))}
          </div>
        )}

        {/* ── Service groups ──────────────────────────────────────── */}
        {groups.map(({ tag, services }) => (
          <div key={tag}>
            {hasMultipleGroups && tag && (
              <h2
                className="text-xs font-semibold uppercase tracking-wider mb-2 px-0.5"
                style={brand ? { color: brand } : undefined}
              >
                {!brand && <span className="text-secondary-light">{tag}</span>}
                {brand && tag}
              </h2>
            )}
            <div
              className="bg-surface rounded-xl overflow-hidden border"
              style={brand ? { borderColor: `${brand}30` } : undefined}
            >
              {!brand && <div className="border-neutral-medium" />}
              {services.map((svc) => <ServiceRow key={svc.id} svc={svc} />)}
            </div>
          </div>
        ))}

        {data.services.length === 0 && (
          <div className="bg-surface border border-neutral-medium rounded-xl px-5 py-12 text-center space-y-3">
            <div className="flex justify-center">
              <div className="p-3 rounded-2xl bg-neutral-light">
                <IconServer size={24} className="text-secondary-light" stroke={1.5} />
              </div>
            </div>
            <p className="text-sm text-secondary-light">No services configured.</p>
          </div>
        )}

        {/* ── Incident history ────────────────────────────────────── */}
        <div className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-secondary-light px-0.5">
            Incident History
          </h2>
          <IncidentHistorySection incidents={data.past_incidents} />
        </div>

        {/* ── Maintenance history ─────────────────────────────────── */}
        {data.past_maintenance.length > 0 && (
          <div className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-secondary-light px-0.5">
              Maintenance History
            </h2>
            <PastMaintenanceSection items={data.past_maintenance} />
          </div>
        )}

        {/* ── Subscribe form ──────────────────────────────────────── */}
        {slug && <SubscribeForm slug={slug} />}

        {/* ── Legend + footer ─────────────────────────────────────── */}
        <div className="flex flex-col items-center gap-3 pb-4">
          <UptimeLegend />
          <p className="text-xs text-secondary-light">
            Updated {timeAgo(data.generated_at)} · auto-refreshes every 30s
          </p>
        </div>

      </div>
    </div>
  );
}
