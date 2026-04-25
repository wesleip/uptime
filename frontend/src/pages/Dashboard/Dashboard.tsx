import { useEffect, useState } from "react";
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

type ServiceStatus = "UP" | "DOWN" | "DEGRADED" | "PAUSED";

interface Service {
  id: string;
  name: string;
  url: string;
  status: ServiceStatus;
  latency?: number | null;
  lastCheck?: string | null;
  tags?: string[];
  ssl_expires_at?: string | null;
}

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
        <MetricCard
          icon={ActivityIcon}
          title="Avg Uptime"
          value={`${avgUptime.toFixed(1)}%`}
          color="text-success"
        />
        <MetricCard
          icon={TotalServer}
          title="Total Services"
          value={total}
          color="text-secondary"
        />
        <MetricCard
          icon={StatusUp}
          title="Healthy"
          value={online}
          color="text-success"
        />
        <MetricCard
          icon={StatusDown}
          title="Incidents"
          value={offline}
          color="text-error"
        />
        <MetricCard
          icon={StatusDegraded}
          title="Degraded"
          value={degraded}
          color="text-warning"
        />
        <MetricCard
          icon={ServicePaused}
          title="Paused"
          value={paused}
          color="text-secondary-light"
        />
      </div>

      {/* SERVICES */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-secondary uppercase tracking-wide">
            Services
          </h2>
          <span className="text-xs text-secondary-light">
            {services.length} total
          </span>
        </div>

        {loading ? (
          <div className="text-center py-12 text-secondary-light text-sm">
            Loading services...
          </div>
        ) : services.length === 0 ? (
          <div className="text-center py-12 text-secondary-light text-sm">
            No services registered yet
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
            {services.map((service) => (
              <ServiceCard key={service.id} service={service} />
            ))}
          </div>
        )}
      </div>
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
        <p className="text-xs font-medium text-secondary-light uppercase tracking-wide">
          {title}
        </p>
        {Icon && <Icon className={`w-4 h-4 ${color}`} />}
      </div>
      <p className={`text-2xl font-bold ${color}`}>{value}</p>
    </div>
  );
}
