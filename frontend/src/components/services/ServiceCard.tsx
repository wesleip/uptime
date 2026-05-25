import { useNavigate } from "react-router-dom";
import { IconCheck, IconStar, IconStarFilled, IconLink, IconClock, IconActivity } from "@tabler/icons-react";
import { groupColor } from "../../utils/groupColor";

type ServiceStatus = "UP" | "DOWN" | "DEGRADED" | "PAUSED" | "MAINTENANCE";
type MonitorType = "HTTP" | "TCP" | "ICMP" | "WEBSOCKET";

const monitorTypeLabel: Record<MonitorType, string> = {
  HTTP: "HTTP",
  TCP: "TCP",
  ICMP: "ICMP",
  WEBSOCKET: "WS",
};

type PriorityLevel = "critical" | "high" | "medium" | "low";

interface Service {
  id: number;
  name: string;
  url: string;
  status: ServiceStatus;
  latency?: number | null;
  lastCheck?: string | null;
  tags?: string[];
  ssl_expires_at?: string | null;
  monitor_type?: MonitorType | null;
  sla_target?: number | null;
  sla_met?: boolean | null;
  group_id?: number | null;
  group_name?: string | null;
  depends_on?: number | null;
  depends_on_name?: string | null;
  is_affected?: boolean;
  priority?: string | null;
}

const statusConfig: Record<ServiceStatus, { dot: string; badge: string; label: string }> = {
  UP: {
    dot: "bg-success animate-pulse",
    badge: "bg-success/10 text-success",
    label: "UP",
  },
  DOWN: {
    dot: "bg-error",
    badge: "bg-error/10 text-error",
    label: "DOWN",
  },
  DEGRADED: {
    dot: "bg-warning animate-pulse [animation-duration:2s]",
    badge: "bg-warning/10 text-warning",
    label: "DEGRADED",
  },
  PAUSED: {
    dot: "bg-neutral-medium",
    badge: "bg-neutral-light text-secondary-light",
    label: "PAUSED",
  },
  MAINTENANCE: {
    dot: "bg-blue-400",
    badge: "bg-blue-500/15 text-blue-500",
    label: "MAINTENANCE",
  },
};

const PRIORITY_CFG: Record<PriorityLevel, { label: string; badge: string; border: string } | null> = {
  critical: { label: "Critical", badge: "bg-error/15 text-error border border-error/30",   border: "border-error/50" },
  high:     { label: "High",     badge: "bg-warning/15 text-warning border border-warning/30", border: "border-warning/40" },
  medium:   null,
  low:      null,
};

function PriorityBadge({ priority }: { priority?: string | null }) {
  if (!priority) return null;
  const cfg = PRIORITY_CFG[priority as PriorityLevel];
  if (!cfg) return null;
  return (
    <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${cfg.badge}`}>
      {cfg.label}
    </span>
  );
}

function SslBadge({ ssl_expires_at }: { ssl_expires_at?: string | null }) {
  if (!ssl_expires_at) return null;
  const days = Math.ceil((new Date(ssl_expires_at).getTime() - Date.now()) / 86400000);
  if (days > 30) return null;
  const color = days <= 7 ? "bg-error/15 text-error" : "bg-warning/15 text-warning";
  return (
    <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${color}`}>
      SSL {days}d
    </span>
  );
}

export default function ServiceCard({
  service,
  selected = false,
  onToggleSelect,
  isFavorite = false,
  onToggleFavorite,
}: {
  service: Service;
  selected?: boolean;
  onToggleSelect?: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}) {
  const navigate = useNavigate();
  const cfg = statusConfig[service.status] ?? statusConfig.PAUSED;
  const priorityCfg = service.priority ? PRIORITY_CFG[service.priority as PriorityLevel] : null;

  const latency = service.latency != null ? `${service.latency}ms` : "—";
  const lastCheck = service.lastCheck
    ? new Date(service.lastCheck).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo" })
    : "—";

  return (
    <div
      onClick={() => navigate(`/service-details/${service.id}`)}
      className={`group relative flex flex-col rounded-2xl p-5 bg-surface border shadow-sm cursor-pointer transition-all duration-300 hover:shadow-md hover:-translate-y-1
        ${selected ? "border-primary ring-2 ring-primary/25" : priorityCfg ? priorityCfg.border : "border-neutral-medium"}`}
    >
      <div className="flex items-center justify-between mb-3 gap-2">
        {onToggleSelect && (
          <div
            onClick={(e) => { e.stopPropagation(); onToggleSelect(); }}
            className={`w-[18px] h-[18px] rounded flex-shrink-0 border-2 flex items-center justify-center transition-colors
              ${selected
                ? "bg-primary border-primary"
                : "border-neutral-medium bg-surface hover:border-primary/60"}`}
          >
            {selected && <IconCheck size={11} stroke={3} className="text-white" />}
          </div>
        )}
        <h2 className="font-semibold text-sm text-secondary truncate flex-1">{service.name}</h2>
        <span className={`w-2.5 h-2.5 flex-shrink-0 rounded-full ${cfg.dot}`} />
        {onToggleFavorite && (
          <button
            onClick={(e) => { e.stopPropagation(); onToggleFavorite(); }}
            className={`flex-shrink-0 transition-colors ${
              isFavorite
                ? "text-warning"
                : "text-secondary-light/30 hover:text-warning/70"
            }`}
            aria-label={isFavorite ? "Unpin service" : "Pin service"}
          >
            {isFavorite ? <IconStarFilled size={14} /> : <IconStar size={14} />}
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5 mb-3 flex-wrap">
        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${cfg.badge}`}>
          {cfg.label}
        </span>
        {service.monitor_type && service.monitor_type !== "HTTP" && (
          <span className="px-1.5 py-0.5 rounded text-xs font-medium bg-neutral-light text-secondary-light border border-neutral-medium">
            {monitorTypeLabel[service.monitor_type]}
          </span>
        )}
        {service.is_affected && (
          <span className="px-1.5 py-0.5 rounded text-xs font-medium bg-orange-500/15 text-orange-500">
            AFFECTED
          </span>
        )}
        {service.group_name && (
          <span
            className="px-1.5 py-0.5 rounded text-xs font-medium text-white/90"
            style={{ backgroundColor: groupColor(service.group_id ?? 0) }}
          >
            {service.group_name}
          </span>
        )}
        <PriorityBadge priority={service.priority} />
        <SslBadge ssl_expires_at={service.ssl_expires_at} />
        {service.sla_target != null && (
          <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${
            service.sla_met == null
              ? "bg-neutral-light text-secondary-light border border-neutral-medium"
              : service.sla_met
                ? "bg-success/15 text-success"
                : "bg-error/15 text-error"
          }`}>
            SLA {service.sla_target}%
          </span>
        )}
      </div>

      {service.tags && service.tags.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-3">
          {service.tags.slice(0, 3).map((tag) => (
            <span key={tag} className="px-1.5 py-0.5 rounded text-xs bg-primary/10 text-primary">
              {tag}
            </span>
          ))}
          {service.tags.length > 3 && (
            <span className="text-xs text-secondary-light">+{service.tags.length - 3}</span>
          )}
        </div>
      )}

      <div className="space-y-1.5 mt-auto">
        <div className="flex items-start gap-1.5">
          <IconLink size={11} className="text-secondary-light flex-shrink-0 mt-0.5" stroke={1.5} />
          <span className="text-xs text-secondary-light break-all leading-snug">{service.url || "—"}</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1 text-xs text-secondary-light">
            <IconActivity size={11} stroke={1.5} />
            {latency}
          </span>
          <span className="flex items-center gap-1 text-xs text-secondary-light">
            <IconClock size={11} stroke={1.5} />
            {lastCheck}
          </span>
        </div>
      </div>

      <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-primary/10 to-transparent rounded-b-2xl flex items-end justify-end px-4 pb-2 opacity-0 group-hover:opacity-100 transition-all duration-200 pointer-events-none">
        <span className="text-xs text-primary font-semibold">View details →</span>
      </div>
    </div>
  );
}
