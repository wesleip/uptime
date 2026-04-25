import { useEffect, useState } from "react";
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

export default function ListServices() {
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTag, setActiveTag] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedService, setSelectedService] = useState<Service | null>(null);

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

  useEffect(() => {
    fetchServices();
    const interval = setInterval(fetchServices, 5000);
    return () => clearInterval(interval);
  }, []);

  const allTags = Array.from(new Set(services.flatMap((s) => s.tags ?? [])));

  const filtered = activeTag
    ? services.filter((s) => s.tags?.includes(activeTag))
    : services;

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
      } else {
        const response = await api.post("/api/v1/services/", service);
        setServices((prev) => [response.data, ...prev]);
      }
      setIsModalOpen(false);
    } catch (error) {
      console.error("Erro ao salvar serviço:", error);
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
        <button
          onClick={openCreate}
          className="px-4 py-2 text-sm bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors"
        >
          + New Service
        </button>
      </div>

      {/* TAG FILTER */}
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

      {/* GRID */}
      {loading ? (
        <div className="text-center text-secondary-light">Loading services...</div>
      ) : filtered.length === 0 ? (
        <div className="text-center text-secondary-light">
          {activeTag ? `No services tagged "${activeTag}"` : "No services found"}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {filtered.map((service) => (
            <ServiceCard key={service.id} service={service} />
          ))}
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
