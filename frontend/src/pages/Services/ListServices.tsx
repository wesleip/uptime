import { useEffect, useState, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { IconLayoutGrid, IconList, IconSearch } from "@tabler/icons-react";
import toast from "react-hot-toast";
import ServiceCard from "../../components/services/ServiceCard";
import ServiceModal from "./ServiceModal";
import api from "../../services/api";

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

const PAGE_SIZE = 12;

export default function ListServices() {
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedService, setSelectedService] = useState<Service | null>(null);

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchServices = useCallback(async () => {
    try {
      const response = await api.get("/api/v1/services/");
      setServices(response.data.services);
    } catch (error) {
      console.error("Erro ao buscar serviços:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  function startPolling() {
    if (intervalRef.current) return;
    intervalRef.current = setInterval(fetchServices, 5000);
  }

  function stopPolling() {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }

  useEffect(() => {
    fetchServices();
    startPolling();

    function onVisibilityChange() {
      if (document.hidden) stopPolling();
      else { fetchServices(); startPolling(); }
    }

    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      stopPolling();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [fetchServices]);

  const allTags = Array.from(new Set(services.flatMap((s) => s.tags ?? [])));

  const filtered = services
    .filter((s) => !activeTag || s.tags?.includes(activeTag))
    .filter((s) =>
      !search ||
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.url.toLowerCase().includes(search.toLowerCase())
    );

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  // Reset to page 1 when filters change
  useEffect(() => { setPage(1); }, [activeTag, search]);

  function openCreate() {
    setSelectedService(null);
    setIsModalOpen(true);
  }

  async function handleSave(service: any, isEdit: boolean) {
    try {
      if (isEdit) {
        const { id, ...payload } = service;
        const response = await api.put(`/api/v1/services/${id}`, payload);
        setServices((prev) => prev.map((s) => (s.id === id ? response.data : s)));
        toast.success("Service updated successfully.");
      } else {
        const response = await api.post("/api/v1/services/", service);
        setServices((prev) => [response.data, ...prev]);
        toast.success("Service added successfully.");
      }
      setIsModalOpen(false);
    } catch (error) {
      console.error("Erro ao salvar serviço:", error);
      toast.error("Failed to save service. Please try again.");
    }
  }

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-secondary">Services</h1>
          <p className="text-sm text-secondary-light mt-1">Monitor your APIs and endpoints</p>
        </div>
        <div className="flex items-center gap-3">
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
          <button
            onClick={openCreate}
            className="px-4 py-2 text-sm bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors"
          >
            + New Service
          </button>
        </div>
      </div>

      {/* SEARCH + TAG FILTER */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <IconSearch size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-light" />
          <input
            type="search"
            placeholder="Search by name or URL..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-sm rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-2 focus:ring-primary/40 transition"
          />
        </div>

        {allTags.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setActiveTag(null)}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                activeTag === null
                  ? "bg-primary text-white"
                  : "bg-neutral-light text-secondary hover:bg-neutral-medium"
              }`}
            >
              All
            </button>
            {allTags.map((tag) => (
              <button
                key={tag}
                onClick={() => setActiveTag(activeTag === tag ? null : tag)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                  activeTag === tag
                    ? "bg-primary text-white"
                    : "bg-neutral-light text-secondary hover:bg-neutral-medium"
                }`}
              >
                {tag}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* CONTENT */}
      {loading ? (
        <div className="text-center text-secondary-light py-12">Loading services...</div>
      ) : filtered.length === 0 ? (
        <div className="text-center text-secondary-light py-12">
          {search
            ? `No services matching "${search}"`
            : activeTag
            ? `No services tagged "${activeTag}"`
            : "No services found"}
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {paginated.map((service) => (
            <ServiceCard key={service.id} service={service} />
          ))}
        </div>
      ) : (
        <ServiceList services={paginated} />
      )}

      {/* PAGINATION */}
      {!loading && totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={currentPage === 1}
            className="px-3 py-1.5 text-sm rounded-lg bg-neutral-light text-secondary hover:bg-neutral-medium disabled:opacity-40 transition-colors"
          >
            Previous
          </button>
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              onClick={() => setPage(p)}
              className={`w-8 h-8 text-sm rounded-lg transition-colors ${
                p === currentPage
                  ? "bg-primary text-white"
                  : "bg-neutral-light text-secondary hover:bg-neutral-medium"
              }`}
            >
              {p}
            </button>
          ))}
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage === totalPages}
            className="px-3 py-1.5 text-sm rounded-lg bg-neutral-light text-secondary hover:bg-neutral-medium disabled:opacity-40 transition-colors"
          >
            Next
          </button>
        </div>
      )}

      {/* MODAL */}
      <ServiceModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        service={selectedService}
        onSave={handleSave}
      />
    </div>
  );
}

function ServiceList({ services }: { services: Service[] }) {
  const navigate = useNavigate();

  return (
    <div className="rounded-xl border border-neutral-medium overflow-hidden">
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

            <span className="text-xs text-secondary-light w-20 text-right tabular-nums">{latency}</span>
            <span className="text-xs text-secondary-light w-24 text-right tabular-nums">{lastCheck}</span>
            <span className={`px-2 py-0.5 rounded-full text-xs font-medium w-24 text-center ${cfg.badge}`}>
              {cfg.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}
