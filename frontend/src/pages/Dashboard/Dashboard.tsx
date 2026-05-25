import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { IconLayoutGrid, IconList, IconFilter, IconX, IconDeviceTv, IconStar, IconStarFilled, IconServer } from "@tabler/icons-react";
import { useFavorites } from "../../hooks/useFavorites";
import ServiceCard from "../../components/services/ServiceCard";
import api from "../../services/api";
import {
  StatusUp,
  StatusDown,
  StatusDegraded,
  ActivityIcon,
  TotalServer,
  ServicePaused,
} from "../../components/icons/StatusIcons";

type ServiceStatus = "UP" | "DOWN" | "DEGRADED" | "PAUSED" | "MAINTENANCE";

interface Service {
  id: number;
  name: string;
  url: string;
  status: ServiceStatus;
  latency?: number | null;
  lastCheck?: string | null;
  tags?: string[];
  ssl_expires_at?: string | null;
  creator_username?: string | null;
  creator_area?: string | null;
}

const statusConfig: Record<ServiceStatus, { dot: string; badge: string; label: string }> = {
  UP: { dot: "bg-success animate-pulse", badge: "bg-success/10 text-success", label: "UP" },
  DOWN: { dot: "bg-error", badge: "bg-error/10 text-error", label: "DOWN" },
  DEGRADED: { dot: "bg-warning animate-pulse [animation-duration:2s]", badge: "bg-warning/10 text-warning", label: "DEGRADED" },
  PAUSED: { dot: "bg-neutral-medium", badge: "bg-neutral-light text-secondary-light", label: "PAUSED" },
  MAINTENANCE: { dot: "bg-blue-400", badge: "bg-blue-500/15 text-blue-500", label: "MAINTENANCE" },
};

const STATUS_OPTIONS: { value: ServiceStatus | ""; label: string }[] = [
  { value: "", label: "All" },
  { value: "UP", label: "UP" },
  { value: "DOWN", label: "DOWN" },
  { value: "DEGRADED", label: "Degraded" },
  { value: "PAUSED", label: "Paused" },
];

function calculateAverageUptime(services: Service[]) {
  if (services.length === 0) return 0;
  let total = 0;
  let count = 0;
  for (const service of services) {
    if (service.status === "PAUSED") continue;
    if (service.status === "UP") total += 100;
    else if (service.status === "DEGRADED") total += 50;
    count++;
  }
  return count === 0 ? 0 : total / count;
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  // Filters
  const [showFilters, setShowFilters] = useState(false);
  const [filterStatus, setFilterStatus] = useState<ServiceStatus | "">("");
  const [filterTag, setFilterTag] = useState("");
  const [filterArea, setFilterArea] = useState("");
  const [filterResponsible, setFilterResponsible] = useState("");

  useEffect(() => {
    async function fetchServices() {
      try {
        const response = await api.get("/api/v1/services/");
        setServices(response.data.services);
      } catch (error) {
        console.error("Erro ao buscar serviços:", error);
      } finally {
        setLoading(false);
      }
    }

    fetchServices();
    const interval = setInterval(fetchServices, 5000);
    return () => clearInterval(interval);
  }, []);

  // Derive unique option lists
  const allTags = useMemo(() => {
    const set = new Set<string>();
    services.forEach((s) => s.tags?.forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [services]);

  const allAreas = useMemo(() => {
    const set = new Set<string>();
    services.forEach((s) => { if (s.creator_area) set.add(s.creator_area); });
    return Array.from(set).sort();
  }, [services]);

  const allResponsibles = useMemo(() => {
    const set = new Set<string>();
    services.forEach((s) => { if (s.creator_username) set.add(s.creator_username); });
    return Array.from(set).sort();
  }, [services]);

  const { favorites, toggle: toggleFavorite } = useFavorites();

  const activeFilterCount = [filterStatus, filterTag, filterArea, filterResponsible].filter(Boolean).length;

  const filteredServices = useMemo(() => {
    const filtered = services.filter((s) => {
      if (filterStatus && s.status !== filterStatus) return false;
      if (filterTag && !(s.tags ?? []).includes(filterTag)) return false;
      if (filterArea && s.creator_area !== filterArea) return false;
      if (filterResponsible && s.creator_username !== filterResponsible) return false;
      return true;
    });
    return [...filtered].sort((a, b) => {
      const af = favorites.has(a.id) ? 0 : 1;
      const bf = favorites.has(b.id) ? 0 : 1;
      return af - bf;
    });
  }, [services, filterStatus, filterTag, filterArea, filterResponsible, favorites]);

  function clearFilters() {
    setFilterStatus("");
    setFilterTag("");
    setFilterArea("");
    setFilterResponsible("");
  }

  const total = filteredServices.length;
  const online = filteredServices.filter((s) => s.status === "UP").length;
  const offline = filteredServices.filter((s) => s.status === "DOWN").length;
  const degraded = filteredServices.filter((s) => s.status === "DEGRADED").length;
  const paused = filteredServices.filter((s) => s.status === "PAUSED").length;
  const avgUptime = calculateAverageUptime(filteredServices);

  return (
    <div className="space-y-8">
      {/* PAGE HEADER */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-secondary">Dashboard</h1>
          <p className="text-sm text-secondary-light mt-1">
            Overview of all monitored endpoints
          </p>
        </div>
        <button
          onClick={() => navigate("/kiosk")}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-medium bg-surface text-secondary-light hover:text-secondary hover:bg-surface-hover transition-colors text-sm"
          title="Kiosk mode"
        >
          <IconDeviceTv size={16} />
          <span className="hidden sm:inline">Kiosk</span>
        </button>
      </div>

      {/* METRIC CARDS */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        <MetricCard icon={ActivityIcon} title="Avg Uptime" value={loading ? null : `${avgUptime.toFixed(1)}%`} colorClass="text-success" bgClass="bg-success/10" />
        <MetricCard icon={TotalServer} title="Total Services" value={loading ? null : total} colorClass="text-primary" bgClass="bg-primary/10" />
        <MetricCard icon={StatusUp} title="Healthy" value={loading ? null : online} colorClass="text-success" bgClass="bg-success/10" />
        <MetricCard icon={StatusDown} title="Incidents" value={loading ? null : offline} colorClass="text-error" bgClass="bg-error/10" highlight={!loading && offline > 0} />
        <MetricCard icon={StatusDegraded} title="Degraded" value={loading ? null : degraded} colorClass="text-warning" bgClass="bg-warning/10" highlight={!loading && degraded > 0} />
        <MetricCard icon={ServicePaused} title="Paused" value={loading ? null : paused} colorClass="text-secondary-light" bgClass="bg-neutral-light" />
      </div>

      {/* SERVICES */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-secondary uppercase tracking-wide">
            Services
          </h2>
          <div className="flex items-center gap-3">
            <span className="text-xs text-secondary-light">
              {activeFilterCount > 0
                ? `${filteredServices.length} of ${services.length}`
                : `${services.length} total`}
            </span>

            {/* Filter toggle */}
            <button
              onClick={() => setShowFilters((p) => !p)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs transition-colors
                ${showFilters
                  ? "bg-primary/10 border-primary/20 text-primary"
                  : "bg-surface border-neutral-medium text-secondary-light hover:text-secondary hover:bg-surface-hover"}`}
            >
              <IconFilter size={13} />
              Filters
              {activeFilterCount > 0 && (
                <span className="ml-0.5 w-4 h-4 rounded-full bg-primary text-white text-[9px] font-bold flex items-center justify-center">
                  {activeFilterCount}
                </span>
              )}
            </button>

            {/* View mode */}
            <div className="flex items-center gap-1 bg-neutral-light rounded-lg p-1">
              <button
                onClick={() => setViewMode("grid")}
                className={`p-1.5 rounded-md transition-colors ${
                  viewMode === "grid"
                    ? "bg-surface text-secondary shadow-sm"
                    : "text-secondary-light hover:text-secondary"
                }`}
                title="Grid view"
              >
                <IconLayoutGrid size={15} stroke={1.5} />
              </button>
              <button
                onClick={() => setViewMode("list")}
                className={`p-1.5 rounded-md transition-colors ${
                  viewMode === "list"
                    ? "bg-surface text-secondary shadow-sm"
                    : "text-secondary-light hover:text-secondary"
                }`}
                title="List view"
              >
                <IconList size={15} stroke={1.5} />
              </button>
            </div>
          </div>
        </div>

        {/* Filter panel */}
        {showFilters && (
          <div className="mb-4 rounded-xl border border-neutral-medium bg-surface p-4 space-y-3">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Status */}
              <div>
                <label className="text-xs text-secondary-light mb-1 block">Status</label>
                <div className="flex flex-wrap gap-1">
                  {STATUS_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => setFilterStatus(opt.value as ServiceStatus | "")}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors
                        ${filterStatus === opt.value
                          ? "bg-primary text-white border-primary"
                          : "bg-surface border-neutral-medium text-secondary-light hover:border-primary/40 hover:text-secondary"}`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Tag */}
              <div>
                <label className="text-xs text-secondary-light mb-1 block">Tag</label>
                <select
                  value={filterTag}
                  onChange={(e) => setFilterTag(e.target.value)}
                  className="w-full rounded-lg border border-neutral-medium bg-surface text-secondary text-sm px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary/40"
                >
                  <option value="">All tags</option>
                  {allTags.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>

              {/* Area */}
              <div>
                <label className="text-xs text-secondary-light mb-1 block">Area</label>
                <select
                  value={filterArea}
                  onChange={(e) => setFilterArea(e.target.value)}
                  className="w-full rounded-lg border border-neutral-medium bg-surface text-secondary text-sm px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary/40"
                >
                  <option value="">All areas</option>
                  {allAreas.map((a) => <option key={a} value={a}>{a}</option>)}
                </select>
              </div>

              {/* Responsible */}
              <div>
                <label className="text-xs text-secondary-light mb-1 block">Responsible</label>
                <select
                  value={filterResponsible}
                  onChange={(e) => setFilterResponsible(e.target.value)}
                  className="w-full rounded-lg border border-neutral-medium bg-surface text-secondary text-sm px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary/40"
                >
                  <option value="">All users</option>
                  {allResponsibles.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
            </div>

            {activeFilterCount > 0 && (
              <div className="flex items-center gap-2">
                {/* Active filter chips */}
                <div className="flex flex-wrap gap-1.5 flex-1">
                  {filterStatus && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs">
                      Status: {filterStatus}
                      <button onClick={() => setFilterStatus("")}><IconX size={10} /></button>
                    </span>
                  )}
                  {filterTag && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs">
                      Tag: {filterTag}
                      <button onClick={() => setFilterTag("")}><IconX size={10} /></button>
                    </span>
                  )}
                  {filterArea && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs">
                      Area: {filterArea}
                      <button onClick={() => setFilterArea("")}><IconX size={10} /></button>
                    </span>
                  )}
                  {filterResponsible && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs">
                      By: {filterResponsible}
                      <button onClick={() => setFilterResponsible("")}><IconX size={10} /></button>
                    </span>
                  )}
                </div>
                <button
                  onClick={clearFilters}
                  className="text-xs text-secondary-light hover:text-secondary transition-colors"
                >
                  Clear all
                </button>
              </div>
            )}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="rounded-2xl border border-neutral-medium bg-surface p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="skeleton h-4 w-32" />
                  <div className="skeleton h-2.5 w-2.5 rounded-full" />
                </div>
                <div className="skeleton h-5 w-20 rounded-full" />
                <div className="space-y-1.5">
                  <div className="skeleton h-3 w-full" />
                  <div className="skeleton h-3 w-3/4" />
                  <div className="skeleton h-3 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredServices.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
            <div className="p-4 rounded-2xl bg-neutral-light">
              <IconServer size={32} className="text-secondary-light" stroke={1.5} />
            </div>
            {services.length === 0 ? (
              <>
                <p className="text-base font-medium text-secondary">No services yet</p>
                <p className="text-sm text-secondary-light max-w-xs">
                  Add your first service to start monitoring endpoints and APIs.
                </p>
                <button
                  onClick={() => window.location.assign("/list-services")}
                  className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark transition-colors"
                >
                  Add a service
                </button>
              </>
            ) : (
              <>
                <p className="text-base font-medium text-secondary">No matches</p>
                <p className="text-sm text-secondary-light">No services match the active filters.</p>
                <button
                  onClick={clearFilters}
                  className="px-4 py-2 rounded-lg border border-neutral-medium bg-surface text-secondary text-sm hover:bg-surface-hover transition-colors"
                >
                  Clear filters
                </button>
              </>
            )}
          </div>
        ) : viewMode === "grid" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredServices.map((service) => (
              <ServiceCard
                key={service.id}
                service={service}
                isFavorite={favorites.has(service.id)}
                onToggleFavorite={() => toggleFavorite(service.id)}
              />
            ))}
          </div>
        ) : (
          <ServiceList
            services={filteredServices}
            favorites={favorites}
            onToggleFavorite={toggleFavorite}
          />
        )}
      </div>
    </div>
  );
}

function ServiceList({
  services,
  favorites = new Set<number>(),
  onToggleFavorite,
}: {
  services: Service[];
  favorites?: Set<number>;
  onToggleFavorite?: (id: number) => void;
}) {
  const navigate = useNavigate();

  return (
    <div className="rounded-xl border border-neutral-medium overflow-hidden">
      {/* header row */}
      <div className="grid grid-cols-[auto_1fr_auto_auto_auto] items-center gap-4 px-4 py-2 bg-neutral-light border-b border-neutral-medium">
        <span className="w-4" />
        <span className="text-xs font-medium text-secondary-light uppercase tracking-wide">Service</span>
        <span className="text-xs font-medium text-secondary-light uppercase tracking-wide w-20 text-right">Latency</span>
        <span className="text-xs font-medium text-secondary-light uppercase tracking-wide w-24 text-right">Last check</span>
        <span className="text-xs font-medium text-secondary-light uppercase tracking-wide w-24 text-right">Status</span>
      </div>

      {services.map((service, i) => {
        const cfg = statusConfig[service.status] ?? statusConfig.PAUSED;
        const latency = service.latency != null ? `${service.latency}ms` : "—";
        const lastCheck = service.lastCheck
          ? new Date(service.lastCheck).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo" })
          : "—";

        const sslDays = service.ssl_expires_at
          ? Math.ceil((new Date(service.ssl_expires_at).getTime() - Date.now()) / 86400000)
          : null;
        const showSsl = sslDays !== null && sslDays <= 30;
        const sslColor = sslDays !== null && sslDays <= 7 ? "bg-error/15 text-error" : "bg-warning/15 text-warning";
        const isFav = favorites.has(service.id);

        return (
          <div
            key={service.id}
            onClick={() => navigate(`/service-details/${service.id}`)}
            className={`grid grid-cols-[auto_1fr_auto_auto_auto] items-center gap-4 px-4 py-3 cursor-pointer transition-colors hover:bg-surface-hover ${
              i !== services.length - 1 ? "border-b border-neutral-medium" : ""
            }`}
          >
            {/* star */}
            <button
              onClick={(e) => { e.stopPropagation(); onToggleFavorite?.(service.id); }}
              className={`flex-shrink-0 transition-colors ${isFav ? "text-warning" : "text-secondary-light/30 hover:text-warning/70"}`}
              aria-label={isFav ? "Unpin" : "Pin"}
            >
              {isFav ? <IconStarFilled size={14} /> : <IconStar size={14} />}
            </button>

            {/* name + url + tags */}
            <div className="flex items-center gap-3 min-w-0">
              <span className={`w-2 h-2 flex-shrink-0 rounded-full ${cfg.dot}`} />
              <div className="min-w-0">
                <p className="text-sm font-medium text-secondary truncate">{service.name}</p>
                <p className="text-xs text-secondary-light truncate">{service.url}</p>
                {service.tags && service.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1">
                    {service.tags.slice(0, 3).map((tag) => (
                      <span key={tag} className="px-1.5 py-0.5 rounded text-xs bg-primary/10 text-primary">
                        {tag}
                      </span>
                    ))}
                    {service.tags.length > 3 && (
                      <span className="text-xs text-secondary-light">+{service.tags.length - 3}</span>
                    )}
                    {showSsl && (
                      <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${sslColor}`}>
                        SSL {sslDays}d
                      </span>
                    )}
                  </div>
                )}
                {service.creator_username && (
                  <p className="text-[10px] text-secondary-light mt-0.5 truncate">
                    {service.creator_area ? `${service.creator_area} · ` : ""}{service.creator_username}
                  </p>
                )}
              </div>
            </div>

            {/* latency */}
            <span className="text-xs text-secondary-light w-20 text-right tabular-nums">{latency}</span>

            {/* last check */}
            <span className="text-xs text-secondary-light w-24 text-right tabular-nums">{lastCheck}</span>

            {/* status badge */}
            <span className={`px-2 py-0.5 rounded-full text-xs font-medium w-24 text-center ${cfg.badge}`}>
              {cfg.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function MetricCard({
  icon: Icon,
  title,
  value,
  colorClass,
  bgClass,
  highlight = false,
}: {
  icon: any;
  title: string;
  value: string | number | null;
  colorClass: string;
  bgClass: string;
  highlight?: boolean;
}) {
  return (
    <div className={`bg-surface border rounded-xl p-4 flex items-center gap-4 transition-all
      ${highlight ? "border-current/30 shadow-sm" : "border-neutral-medium"}
      ${highlight ? colorClass : ""}`}
    >
      <div className={`${bgClass} rounded-xl p-2.5 flex-shrink-0`}>
        {Icon && <Icon className={`w-5 h-5 ${colorClass}`} />}
      </div>
      <div className="min-w-0">
        {value === null ? (
          <>
            <div className="skeleton h-7 w-16 mb-1" />
            <div className="skeleton h-3 w-24" />
          </>
        ) : (
          <>
            <p className={`text-2xl font-bold leading-none ${colorClass}`}>{value}</p>
            <p className="text-xs font-medium text-secondary-light mt-1 truncate">{title}</p>
          </>
        )}
      </div>
    </div>
  );
}
