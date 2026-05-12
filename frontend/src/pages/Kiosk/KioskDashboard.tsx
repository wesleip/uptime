import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { IconX, IconMaximize, IconMinimize, IconLayoutGrid, IconLayoutList } from "@tabler/icons-react";
import api from "../../services/api";
import { groupColor } from "../../utils/groupColor";

const REFRESH_MS = 10_000;

type ServiceStatus = "UP" | "DOWN" | "DEGRADED" | "PAUSED" | "MAINTENANCE";

interface Service {
  id: number;
  name: string;
  url: string;
  status: ServiceStatus;
  latency?: number | null;
  lastCheck?: string | null;
  tags?: string[];
  group_id?: number | null;
  group_name?: string | null;
  creator_area?: string | null;
  is_affected?: boolean;
}

const STATUS_ORDER: Record<ServiceStatus, number> = {
  DOWN: 0, DEGRADED: 1, MAINTENANCE: 2, PAUSED: 3, UP: 4,
};

const STATUS_CFG: Record<ServiceStatus, {
  dot: string; pulse: boolean;
  badge: string; text: string;
  border: string; glow: string;
  label: string;
}> = {
  UP:          { dot: "bg-success",        pulse: true,  badge: "bg-success/15",      text: "text-success",        border: "border-neutral-medium", glow: "",                        label: "UP" },
  DOWN:        { dot: "bg-error",          pulse: false, badge: "bg-error/20",        text: "text-error",          border: "border-error/50",       glow: "shadow-lg shadow-error/20", label: "DOWN" },
  DEGRADED:    { dot: "bg-warning",        pulse: true,  badge: "bg-warning/15",      text: "text-warning",        border: "border-warning/40",     glow: "shadow-md shadow-warning/10", label: "DEGRADED" },
  PAUSED:      { dot: "bg-neutral-medium", pulse: false, badge: "bg-neutral-light",   text: "text-secondary-light", border: "border-neutral-medium", glow: "",                        label: "PAUSED" },
  MAINTENANCE: { dot: "bg-blue-400",       pulse: false, badge: "bg-blue-500/15",     text: "text-blue-400",       border: "border-blue-400/30",    glow: "",                        label: "MAINT." },
};

function useClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export default function KioskDashboard() {
  const navigate  = useNavigate();
  const [services, setServices]     = useState<Service[]>([]);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [progress, setProgress]     = useState(0);
  const [filterStatus, setFilterStatus] = useState<ServiceStatus | "">("");
  const [cardSize, setCardSize]     = useState<"compact" | "large">("large");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const progressRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const now = useClock();

  // ── Data fetching ────────────────────────────────────────────────
  useEffect(() => {
    async function fetch() {
      try {
        const res = await api.get("/api/v1/services/");
        setServices(res.data.services);
        setLastUpdate(new Date());
        setProgress(0);
      } catch { /* keep stale */ }
    }
    fetch();
    const id = setInterval(fetch, REFRESH_MS);
    return () => clearInterval(id);
  }, []);

  // ── Progress bar ─────────────────────────────────────────────────
  useEffect(() => {
    if (progressRef.current) clearInterval(progressRef.current);
    const start = Date.now();
    progressRef.current = setInterval(() => {
      const pct = Math.min(100, ((Date.now() - start) / REFRESH_MS) * 100);
      setProgress(pct);
      if (pct >= 100 && progressRef.current) clearInterval(progressRef.current);
    }, 80);
    return () => { if (progressRef.current) clearInterval(progressRef.current); };
  }, [lastUpdate]);

  // ── Keyboard / fullscreen ────────────────────────────────────────
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !document.fullscreenElement) navigate("/dashboard");
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate]);

  useEffect(() => {
    function onFs() { setIsFullscreen(!!document.fullscreenElement); }
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  function toggleFullscreen() {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    else document.exitFullscreen().catch(() => {});
  }

  function exitKiosk() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    navigate("/dashboard");
  }

  // ── Derived data ─────────────────────────────────────────────────
  const counts = {
    total:   services.length,
    up:      services.filter((s) => s.status === "UP").length,
    down:    services.filter((s) => s.status === "DOWN").length,
    deg:     services.filter((s) => s.status === "DEGRADED").length,
    paused:  services.filter((s) => s.status === "PAUSED").length,
    maint:   services.filter((s) => s.status === "MAINTENANCE").length,
  };

  const hasProblems = counts.down > 0 || counts.deg > 0;

  // Sort: DOWN first, then DEGRADED, MAINTENANCE, PAUSED, UP
  const sorted = [...services].sort(
    (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]
  );

  const displayed = filterStatus
    ? sorted.filter((s) => s.status === filterStatus)
    : sorted;

  // Problem services for the alert banner
  const problems = sorted.filter((s) => s.status === "DOWN" || s.status === "DEGRADED");

  const timeStr = now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const dateStr = now.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "short" });

  return (
    <div className="fixed inset-0 bg-surface flex flex-col overflow-hidden select-none">

      {/* ── HEADER ─────────────────────────────────────────────────── */}
      <header className="flex items-center gap-4 px-6 py-3 border-b border-neutral-medium bg-surface flex-shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-shrink-0">
          <span className="w-2.5 h-2.5 rounded-full bg-primary" />
          <span className="text-sm font-semibold text-secondary tracking-widest uppercase">Uptime</span>
        </div>

        {/* Metric pills */}
        <div className="flex items-center gap-2 flex-1 justify-center flex-wrap">
          <MetricPill label="Total"   value={counts.total}  color="text-secondary"       bg="bg-neutral-light" />
          <MetricPill label="UP"      value={counts.up}     color="text-success"          bg="bg-success/10" />
          {counts.down > 0 && <MetricPill label="DOWN"    value={counts.down}   color="text-error"            bg="bg-error/15" />}
          {counts.deg  > 0 && <MetricPill label="DEGRADED" value={counts.deg}   color="text-warning"          bg="bg-warning/10" />}
          {counts.maint > 0 && <MetricPill label="MAINT."  value={counts.maint} color="text-blue-400"         bg="bg-blue-500/10" />}
          {counts.paused > 0 && <MetricPill label="PAUSED" value={counts.paused} color="text-secondary-light" bg="bg-neutral-light" />}
        </div>

        {/* Clock + controls */}
        <div className="flex items-center gap-3 flex-shrink-0">
          <div className="text-right">
            <p className="text-xl font-mono font-bold text-secondary tabular-nums leading-tight">{timeStr}</p>
            <p className="text-[11px] text-secondary-light capitalize">{dateStr}</p>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setCardSize((s) => s === "large" ? "compact" : "large")}
              className="p-1.5 rounded-lg text-secondary-light hover:text-secondary hover:bg-surface-hover transition-colors"
              title={cardSize === "large" ? "Switch to compact" : "Switch to large"}
            >
              {cardSize === "large" ? <IconLayoutList size={16} /> : <IconLayoutGrid size={16} />}
            </button>
            <button
              onClick={toggleFullscreen}
              className="p-1.5 rounded-lg text-secondary-light hover:text-secondary hover:bg-surface-hover transition-colors"
              title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
            >
              {isFullscreen ? <IconMinimize size={16} /> : <IconMaximize size={16} />}
            </button>
            <button
              onClick={exitKiosk}
              className="p-1.5 rounded-lg text-secondary-light hover:text-error hover:bg-error/8 transition-colors"
              title="Exit kiosk (ESC)"
            >
              <IconX size={16} />
            </button>
          </div>
        </div>
      </header>

      {/* ── REFRESH PROGRESS BAR ───────────────────────────────────── */}
      <div className="h-0.5 bg-neutral-light flex-shrink-0">
        <div className="h-full bg-primary transition-[width] duration-75" style={{ width: `${progress}%` }} />
      </div>

      {/* ── ALERT BANNER (DOWN / DEGRADED) ────────────────────────── */}
      {!filterStatus && hasProblems && (
        <div className="flex-shrink-0 border-b border-error/20 bg-error/5 px-6 py-2">
          <div className="flex items-center gap-3 overflow-x-auto">
            <span className="text-xs font-semibold text-error uppercase tracking-wide flex-shrink-0">
              ⚠ Attention
            </span>
            <div className="flex items-center gap-2 flex-nowrap">
              {problems.map((s) => {
                const cfg = STATUS_CFG[s.status];
                return (
                  <span
                    key={s.id}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border flex-shrink-0 ${cfg.badge} ${cfg.text} ${cfg.border}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${cfg.dot}`} />
                    {s.name}
                    <span className="opacity-60 font-normal">· {cfg.label}</span>
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ── FILTER BAR ─────────────────────────────────────────────── */}
      <div className="flex items-center gap-2 px-6 py-2 border-b border-neutral-medium bg-neutral-light/20 flex-shrink-0">
        <span className="text-xs text-secondary-light mr-1 flex-shrink-0">Filter:</span>
        {(["", "UP", "DOWN", "DEGRADED", "PAUSED", "MAINTENANCE"] as const).map((v) => {
          const count = v === "" ? services.length : services.filter((s) => s.status === v).length;
          const cfg = v !== "" ? STATUS_CFG[v] : null;
          return (
            <button
              key={v}
              onClick={() => setFilterStatus(v)}
              className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors flex-shrink-0
                ${filterStatus === v
                  ? "bg-primary border-primary text-white"
                  : cfg
                    ? `bg-transparent ${cfg.badge} ${cfg.text} border-current/30 hover:opacity-80`
                    : "bg-transparent border-neutral-medium text-secondary-light hover:bg-surface-hover"
                }`}
            >
              {v === "" ? "All" : STATUS_CFG[v].label}
              <span className="ml-1.5 opacity-70">{count}</span>
            </button>
          );
        })}
        <span className="ml-auto text-xs text-secondary-light flex-shrink-0">
          {lastUpdate
            ? `Updated ${lastUpdate.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`
            : "Loading…"}
        </span>
      </div>

      {/* ── SERVICE GRID ───────────────────────────────────────────── */}
      <main className="flex-1 overflow-auto p-4">
        {displayed.length === 0 ? (
          <div className="flex items-center justify-center h-full text-secondary-light text-sm">
            {services.length === 0 ? "Loading services…" : "No services match the selected filter"}
          </div>
        ) : cardSize === "large" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4 auto-rows-min">
            {displayed.map((s) => <KioskCardLarge key={s.id} service={s} />)}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8 gap-2.5 auto-rows-min">
            {displayed.map((s) => <KioskCardCompact key={s.id} service={s} />)}
          </div>
        )}
      </main>
    </div>
  );
}

// ── LARGE CARD (TV mode default) ───────────────────────────────────
function KioskCardLarge({ service }: { service: Service }) {
  const cfg = STATUS_CFG[service.status] ?? STATUS_CFG.PAUSED;
  const latency = service.latency != null ? `${Math.round(service.latency)}ms` : null;
  const isAlert = service.status === "DOWN" || service.status === "DEGRADED";

  return (
    <div className={`rounded-2xl border bg-surface p-5 flex flex-col gap-3 transition-all ${cfg.border} ${cfg.glow} ${isAlert ? "ring-2 ring-inset " + (service.status === "DOWN" ? "ring-error/20" : "ring-warning/15") : ""}`}>
      {/* Name + status dot */}
      <div className="flex items-start gap-3">
        <span className={`w-3 h-3 rounded-full flex-shrink-0 mt-0.5 ${cfg.dot} ${cfg.pulse ? "animate-pulse" : ""}`} />
        <p className="text-base font-bold text-secondary leading-snug line-clamp-2 flex-1">
          {service.name}
        </p>
      </div>

      {/* Status badge + latency */}
      <div className="flex items-center gap-2 pl-6 flex-wrap">
        <span className={`px-2.5 py-1 rounded-full text-xs font-bold tracking-wide ${cfg.badge} ${cfg.text}`}>
          {cfg.label}
        </span>
        {service.is_affected && (
          <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-orange-500/15 text-orange-500">
            AFFECTED
          </span>
        )}
        {latency && (
          <span className="px-2 py-1 rounded-full text-xs font-mono bg-neutral-light text-secondary-light tabular-nums">
            {latency}
          </span>
        )}
      </div>

      {/* URL */}
      <p className="text-xs text-secondary-light truncate pl-6">{service.url}</p>

      {/* Group + tags */}
      <div className="flex flex-wrap gap-1 pl-6">
        {service.group_name && (
          <span
            className="px-1.5 py-0.5 rounded text-[11px] font-medium text-white/90"
            style={{ backgroundColor: groupColor(service.group_id ?? 0) }}
          >
            {service.group_name}
          </span>
        )}
        {service.tags?.slice(0, 2).map((tag) => (
          <span key={tag} className="px-1.5 py-0.5 rounded text-[11px] bg-primary/10 text-primary">
            {tag}
          </span>
        ))}
        {service.creator_area && (
          <span className="px-1.5 py-0.5 rounded text-[11px] bg-neutral-light text-secondary-light">
            {service.creator_area}
          </span>
        )}
      </div>
    </div>
  );
}

// ── COMPACT CARD ───────────────────────────────────────────────────
function KioskCardCompact({ service }: { service: Service }) {
  const cfg = STATUS_CFG[service.status] ?? STATUS_CFG.PAUSED;
  const latency = service.latency != null ? `${Math.round(service.latency)}ms` : null;

  return (
    <div className={`rounded-xl border bg-surface px-3 py-2.5 flex flex-col gap-1.5 transition-all ${cfg.border} ${cfg.glow}`}>
      <div className="flex items-center gap-2">
        <span className={`w-2 h-2 rounded-full flex-shrink-0 ${cfg.dot} ${cfg.pulse ? "animate-pulse" : ""}`} />
        <p className="text-xs font-semibold text-secondary truncate flex-1">{service.name}</p>
      </div>
      <div className="flex items-center gap-1.5 pl-4 flex-wrap">
        <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${cfg.badge} ${cfg.text}`}>
          {cfg.label}
        </span>
        {service.is_affected && (
          <span className="px-1 py-0.5 rounded text-[9px] font-bold bg-orange-500/15 text-orange-500">
            AFFECTED
          </span>
        )}
        {latency && (
          <span className="text-[10px] font-mono text-secondary-light tabular-nums">{latency}</span>
        )}
      </div>
      {service.group_name && (
        <span
          className="ml-4 self-start px-1.5 py-0.5 rounded text-[10px] font-medium text-white/90"
          style={{ backgroundColor: groupColor(service.group_id ?? 0) }}
        >
          {service.group_name}
        </span>
      )}
    </div>
  );
}

// ── METRIC PILL ────────────────────────────────────────────────────
function MetricPill({ label, value, color, bg }: { label: string; value: number; color: string; bg: string }) {
  return (
    <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full ${bg}`}>
      <span className={`text-xl font-bold tabular-nums leading-none ${color}`}>{value}</span>
      <span className="text-xs text-secondary-light font-medium">{label}</span>
    </div>
  );
}
