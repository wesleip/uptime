import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { IconLayoutGrid, IconList } from "@tabler/icons-react";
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
}

const statusConfig: Record<ServiceStatus, { dot: string; badge: string; label: string }> = {
  UP: { dot: "bg-success animate-pulse", badge: "bg-success/10 text-success", label: "UP" },
  DOWN: { dot: "bg-error", badge: "bg-error/10 text-error", label: "DOWN" },
  DEGRADED: { dot: "bg-warning animate-pulse [animation-duration:2s]", badge: "bg-warning/10 text-warning", label: "DEGRADED" },
  PAUSED: { dot: "bg-neutral-medium", badge: "bg-neutral-light text-secondary-light", label: "PAUSED" },
  MAINTENANCE: { dot: "bg-blue-400", badge: "bg-blue-500/15 text-blue-500", label: "MAINTENANCE" },
};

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
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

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

  const total = services.length;
  const online = services.filter((s) => s.status === "UP").length;
  const offline = services.filter((s) => s.status === "DOWN").length;
  const degraded = services.filter((s) => s.status === "DEGRADED").length;
  const paused = services.filter((s) => s.status === "PAUSED").length;
  const avgUptime = calculateAverageUptime(services);

  return (
    <div className="space-y-8">
      {/* PAGE HEADER */}
      <div>
        <h1 className="text-2xl font-semibold text-secondary">Dashboard</h1>
        <p className="text-sm text-secondary-light mt-1">
          Overview of all monitored endpoints
        </p>
      </div>

      {/* METRIC CARDS */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        <MetricCard icon={ActivityIcon} title="Avg Uptime" value={`${avgUptime.toFixed(1)}%`} color="text-success" />
        <MetricCard icon={TotalServer} title="Total Services" value={total} color="text-secondary" />
        <MetricCard icon={StatusUp} title="Healthy" value={online} color="text-success" />
        <MetricCard icon={StatusDown} title="Incidents" value={offline} color="text-error" />
        <MetricCard icon={StatusDegraded} title="Degraded" value={degraded} color="text-warning" />
        <MetricCard icon={ServicePaused} title="Paused" value={paused} color="text-secondary-light" />
      </div>

      {/* SERVICES */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-secondary uppercase tracking-wide">
            Services
          </h2>
          <div className="flex items-center gap-3">
            <span className="text-xs text-secondary-light">{services.length} total</span>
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

        {loading ? (
          <div className="text-center py-12 text-secondary-light text-sm">Loading services...</div>
        ) : services.length === 0 ? (
          <div className="text-center py-12 text-secondary-light text-sm">No services registered yet</div>
        ) : viewMode === "grid" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
            {services.map((service) => (
              <ServiceCard key={service.id} service={service} />
            ))}
          </div>
        ) : (
          <ServiceList services={services} />
        )}
      </div>
    </div>
  );
}

function ServiceList({ services }: { services: Service[] }) {
  const navigate = useNavigate();

  return (
    <div className="rounded-xl border border-neutral-medium overflow-hidden">
      {/* header row */}
      <div className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-4 px-4 py-2 bg-neutral-light border-b border-neutral-medium">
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

        return (
          <div
            key={service.id}
            onClick={() => navigate(`/service-details/${service.id}`)}
            className={`grid grid-cols-[1fr_auto_auto_auto] items-center gap-4 px-4 py-3 cursor-pointer transition-colors hover:bg-surface-hover ${
              i !== services.length - 1 ? "border-b border-neutral-medium" : ""
            }`}
          >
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
  color,
}: {
  icon: any;
  title: string;
  value: string | number;
  color: string;
}) {
  return (
    <div className="bg-surface border border-neutral-medium rounded-xl p-4 space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-secondary-light uppercase tracking-wide">{title}</p>
        {Icon && <Icon className={`w-4 h-4 ${color}`} />}
      </div>
      <p className={`text-2xl font-bold ${color}`}>{value}</p>
    </div>
  );
}
