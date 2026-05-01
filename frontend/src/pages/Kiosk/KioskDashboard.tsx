import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { IconX, IconMaximize, IconMinimize } from "@tabler/icons-react";
import api from "../../services/api";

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
  creator_username?: string | null;
  creator_area?: string | null;
}

const STATUS_CFG: Record<ServiceStatus, { dot: string; ring: string; badge: string; text: string; label: string }> = {
  UP:          { dot: "bg-success",        ring: "ring-success/20",   badge: "bg-success/10",  text: "text-success",        label: "UP" },
  DOWN:        { dot: "bg-error",          ring: "ring-error/30",     badge: "bg-error/10",    text: "text-error",          label: "DOWN" },
  DEGRADED:    { dot: "bg-warning",        ring: "ring-warning/20",   badge: "bg-warning/10",  text: "text-warning",        label: "DEGRADED" },
  PAUSED:      { dot: "bg-neutral-medium", ring: "ring-neutral-medium/30", badge: "bg-neutral-light", text: "text-secondary-light", label: "PAUSED" },
  MAINTENANCE: { dot: "bg-blue-400",       ring: "ring-blue-400/20",  badge: "bg-blue-500/10", text: "text-blue-400",       label: "MAINT." },
};

const FILTER_OPTIONS: { value: ServiceStatus | ""; label: string; color: string }[] = [
  { value: "",           label: "All",      color: "border-neutral-medium text-secondary-light" },
  { value: "UP",         label: "UP",       color: "border-success/40 text-success" },
  { value: "DOWN",       label: "DOWN",     color: "border-error/40 text-error" },
  { value: "DEGRADED",   label: "Degraded", color: "border-warning/40 text-warning" },
  { value: "PAUSED",     label: "Paused",   color: "border-neutral-medium text-secondary-light" },
];

function useClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export default function KioskDashboard() {
  const navigate = useNavigate();
  const [services, setServices] = useState<Service[]>([]);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [progress, setProgress] = useState(0);
  const [filterStatus, setFilterStatus] = useState<ServiceStatus | "">("");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const progressRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const now = useClock();

  useEffect(() => {
    async function fetchServices() {
      try {
        const res = await api.get("/api/v1/services/");
        setServices(res.data.services);
        setLastUpdate(new Date());
        setProgress(0);
      } catch {
        // keep showing stale data
      }
    }
    fetchServices();
    const id = setInterval(fetchServices, REFRESH_MS);
    return () => clearInterval(id);
  }, []);

  // Animate the progress bar between refreshes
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

  // ESC exits kiosk
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !document.fullscreenElement) navigate("/dashboard");
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate]);

  // Track fullscreen state
  useEffect(() => {
    function onFs() { setIsFullscreen(!!document.fullscreenElement); }
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }

  function exitKiosk() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    navigate("/dashboard");
  }

  const displayed = filterStatus
    ? services.filter((s) => s.status === filterStatus)
    : services;

  const total    = services.length;
  const upCount  = services.filter((s) => s.status === "UP").length;
  const downCount = services.filter((s) => s.status === "DOWN").length;
  const degCount  = services.filter((s) => s.status === "DEGRADED").length;
  const pausedCount = services.filter((s) => s.status === "PAUSED").length;

  const timeStr = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const dateStr = now.toLocaleDateString([], { weekday: "short", day: "2-digit", month: "short", year: "numeric" });

  return (
    <div className="fixed inset-0 bg-surface flex flex-col overflow-hidden select-none">

      {/* HEADER */}
      <header className="flex items-center gap-4 px-6 py-3 border-b border-neutral-medium bg-surface/95 backdrop-blur-sm flex-shrink-0">
        {/* Brand */}
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2.5 h-2.5 rounded-full bg-primary flex-shrink-0" />
          <span className="text-sm font-semibold text-secondary tracking-wide uppercase">Uptime Monitor</span>
        </div>

        {/* Metric pills */}
        <div className="flex items-center gap-2 flex-1 justify-center flex-wrap">
          <MetricPill label="Total"    value={total}       color="text-secondary" bg="bg-neutral-light" />
          <MetricPill label="UP"       value={upCount}     color="text-success"   bg="bg-success/10" />
          <MetricPill label="DOWN"     value={downCount}   color="text-error"     bg="bg-error/10" />
          <MetricPill label="DEGRADED" value={degCount}    color="text-warning"   bg="bg-warning/10" />
          <MetricPill label="PAUSED"   value={pausedCount} color="text-secondary-light" bg="bg-neutral-light" />
        </div>

        {/* Clock + controls */}
        <div className="flex items-center gap-4 flex-shrink-0">
          <div className="text-right">
            <p className="text-lg font-mono font-semibold text-secondary tabular-nums leading-tight">{timeStr}</p>
            <p className="text-[11px] text-secondary-light">{dateStr}</p>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={toggleFullscreen}
              className="p-1.5 rounded-lg text-secondary-light hover:text-secondary hover:bg-surface-hover transition-colors"
              title={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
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

      {/* REFRESH PROGRESS BAR */}
      <div className="h-0.5 bg-neutral-light flex-shrink-0">
        <div
          className="h-full bg-primary transition-[width] duration-75"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* FILTER BAR */}
      <div className="flex items-center gap-2 px-6 py-2 border-b border-neutral-medium bg-neutral-light/30 flex-shrink-0">
        <span className="text-xs text-secondary-light mr-1">Filter:</span>
        {FILTER_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            onClick={() => setFilterStatus(opt.value as ServiceStatus | "")}
            className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors
              ${filterStatus === opt.value
                ? "bg-primary border-primary text-white"
                : `bg-transparent ${opt.color} hover:bg-surface-hover`}`}
          >
            {opt.label}
            {opt.value !== "" && (
              <span className="ml-1.5 opacity-70">
                {services.filter((s) => s.status === opt.value).length}
              </span>
            )}
          </button>
        ))}
        <span className="ml-auto text-xs text-secondary-light">
          {lastUpdate ? `Updated ${lastUpdate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}` : "Loading…"}
        </span>
      </div>

      {/* SERVICE GRID */}
      <main className="flex-1 overflow-auto p-4">
        {displayed.length === 0 ? (
          <div className="flex items-center justify-center h-full text-secondary-light text-sm">
            {services.length === 0 ? "Loading services…" : "No services match the selected filter"}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-3 auto-rows-min">
            {displayed.map((service) => (
              <KioskCard key={service.id} service={service} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

function KioskCard({ service }: { service: Service }) {
  const cfg = STATUS_CFG[service.status] ?? STATUS_CFG.PAUSED;
  const latency = service.latency != null ? `${Math.round(service.latency)}ms` : null;
  const isDown = service.status === "DOWN";

  return (
    <div
      className={`rounded-xl border bg-surface p-4 flex flex-col gap-2 transition-all
        ${isDown ? "border-error/40 ring-2 ring-error/20 shadow-lg shadow-error/5" : "border-neutral-medium"}
      `}
    >
      {/* Status dot + name */}
      <div className="flex items-start gap-2">
        <span
          className={`w-2.5 h-2.5 rounded-full flex-shrink-0 mt-0.5
            ${cfg.dot}
            ${service.status === "UP" || service.status === "DEGRADED" ? "animate-pulse" : ""}
          `}
        />
        <p className="text-sm font-semibold text-secondary leading-snug line-clamp-2 flex-1">
          {service.name}
        </p>
      </div>

      {/* URL */}
      <p className="text-xs text-secondary-light truncate pl-4">{service.url}</p>

      {/* Status badge + latency */}
      <div className="flex items-center gap-1.5 pl-4 flex-wrap">
        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${cfg.badge} ${cfg.text}`}>
          {cfg.label}
        </span>
        {latency && (
          <span className="px-2 py-0.5 rounded-full text-[11px] bg-neutral-light text-secondary-light tabular-nums">
            {latency}
          </span>
        )}
      </div>

      {/* Tags */}
      {service.tags && service.tags.length > 0 && (
        <div className="flex flex-wrap gap-1 pl-4">
          {service.tags.slice(0, 3).map((tag) => (
            <span key={tag} className="px-1.5 py-0.5 rounded text-[10px] bg-primary/10 text-primary">
              {tag}
            </span>
          ))}
          {service.tags.length > 3 && (
            <span className="text-[10px] text-secondary-light">+{service.tags.length - 3}</span>
          )}
        </div>
      )}

      {/* Responsible */}
      {service.creator_username && (
        <p className="text-[10px] text-secondary-light pl-4 truncate">
          {service.creator_area ? `${service.creator_area} · ` : ""}{service.creator_username}
        </p>
      )}
    </div>
  );
}

function MetricPill({ label, value, color, bg }: { label: string; value: number; color: string; bg: string }) {
  return (
    <div className={`flex items-center gap-2 px-3 py-1 rounded-full ${bg}`}>
      <span className={`text-lg font-bold tabular-nums leading-none ${color}`}>{value}</span>
      <span className="text-xs text-secondary-light font-medium">{label}</span>
    </div>
  );
}
