import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  IconLayoutGrid,
  IconList,
  IconSearch,
  IconPlayerPause,
  IconPlayerPlay,
  IconTrash,
  IconX,
  IconCheck,
  IconMinus,
  IconStar,
  IconStarFilled,
  IconSettings,
  IconFolders,
  IconUpload,
  IconChevronLeft,
  IconChevronRight,
  IconServer,
} from "@tabler/icons-react";
import { useFavorites } from "../../hooks/useFavorites";
import toast from "react-hot-toast";
import ServiceCard from "../../components/services/ServiceCard";
import ServiceModal from "./ServiceModal";
import BulkConfigModal from "./BulkConfigModal";
import ManageGroupsModal, { type ServiceGroup } from "../../components/services/ManageGroupsModal";
import ImportServicesModal from "./ImportServicesModal";
import api from "../../services/api";
import { groupColor } from "../../utils/groupColor";

// ─────────────────────────────────────────────────────────────────
// Custom checkbox — adapts to light/dark theme via CSS variables
// ─────────────────────────────────────────────────────────────────
function Checkbox({
  checked,
  indeterminate = false,
  onChange,
  onClick,
}: {
  checked: boolean;
  indeterminate?: boolean;
  onChange?: () => void;
  onClick?: (e: React.MouseEvent) => void;
}) {
  return (
    <div
      onClick={onClick ?? onChange}
      className={`w-[18px] h-[18px] rounded flex-shrink-0 border-2 flex items-center justify-center cursor-pointer transition-colors
        ${checked || indeterminate
          ? "bg-primary border-primary"
          : "border-neutral-medium bg-surface hover:border-primary/60"}`}
    >
      {indeterminate && !checked && <IconMinus size={10} stroke={3} className="text-white" />}
      {checked && <IconCheck size={11} stroke={3} className="text-white" />}
    </div>
  );
}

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
  UP:          { dot: "bg-success animate-pulse",                              badge: "bg-success/10 text-success",       label: "UP" },
  DOWN:        { dot: "bg-error",                                              badge: "bg-error/10 text-error",           label: "DOWN" },
  DEGRADED:    { dot: "bg-warning animate-pulse [animation-duration:2s]",     badge: "bg-warning/10 text-warning",       label: "DEGRADED" },
  PAUSED:      { dot: "bg-neutral-medium",                                    badge: "bg-neutral-light text-secondary-light", label: "PAUSED" },
  MAINTENANCE: { dot: "bg-blue-400",                                           badge: "bg-blue-500/15 text-blue-500",     label: "MAINTENANCE" },
};

const PAGE_SIZE = 12;

export default function ListServices() {
  const [services, setServices]     = useState<Service[]>([]);
  const [loading, setLoading]       = useState(true);
  const [activeTag, setActiveTag]   = useState<string | null>(null);
  const [activeGroupId, setActiveGroupId] = useState<number | null>(null);
  const [groups, setGroups]         = useState<ServiceGroup[]>([]);
  const [manageGroupsOpen, setManageGroupsOpen] = useState(false);
  const [viewMode, setViewMode]     = useState<"grid" | "list">("grid");
  const [search, setSearch]         = useState("");
  const [page, setPage]             = useState(1);

  const [isModalOpen, setIsModalOpen]       = useState(false);
  const [selectedService, setSelectedService] = useState<Service | null>(null);

  // Batch selection
  const [selected, setSelected]         = useState<Set<number>>(new Set());
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [bulkConfigOpen, setBulkConfigOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchGroups = useCallback(async () => {
    try {
      const res = await api.get("/api/v1/groups/");
      setGroups(res.data);
    } catch {
      // ignore
    }
  }, []);

  const fetchServices = useCallback(async () => {
    try {
      const response = await api.get("/api/v1/services/");
      setServices(response.data.services);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  function startPolling() {
    if (intervalRef.current) return;
    intervalRef.current = setInterval(fetchServices, 5000);
  }
  function stopPolling() {
    if (intervalRef.current) { clearInterval(intervalRef.current); intervalRef.current = null; }
  }

  useEffect(() => {
    fetchGroups();
    fetchServices();
    startPolling();
    function onVisibility() {
      if (document.hidden) stopPolling();
      else { fetchServices(); startPolling(); }
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => { stopPolling(); document.removeEventListener("visibilitychange", onVisibility); };
  }, [fetchServices, fetchGroups]);

  const { favorites, toggle: toggleFavorite } = useFavorites();

  const allTags = Array.from(new Set(services.flatMap((s) => s.tags ?? [])));

  const filtered = useMemo(() => {
    const f = services
      .filter((s) => !activeGroupId || s.group_id === activeGroupId)
      .filter((s) => !activeTag || s.tags?.includes(activeTag))
      .filter((s) =>
        !search ||
        s.name.toLowerCase().includes(search.toLowerCase()) ||
        s.url.toLowerCase().includes(search.toLowerCase())
      );
    return [...f].sort((a, b) => {
      const af = favorites.has(a.id) ? 0 : 1;
      const bf = favorites.has(b.id) ? 0 : 1;
      return af - bf;
    });
  }, [services, activeGroupId, activeTag, search, favorites]);

  const totalPages  = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated   = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  useEffect(() => { setPage(1); }, [activeGroupId, activeTag, search]);
  // Clear selection when filters change
  useEffect(() => { setSelected(new Set()); }, [activeGroupId, activeTag, search, page]);

  function openCreate() { setSelectedService(null); setIsModalOpen(true); }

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
    } catch {
      toast.error("Failed to save service. Please try again.");
    }
  }

  // ── Selection helpers ────────────────────────────────────────────
  function toggleSelect(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  const pageIds         = paginated.map((s) => s.id);
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selected.has(id));
  const somePageSelected = pageIds.some((id) => selected.has(id)) && !allPageSelected;

  function togglePageSelection() {
    if (allPageSelected) {
      setSelected((prev) => { const next = new Set(prev); pageIds.forEach((id) => next.delete(id)); return next; });
    } else {
      setSelected((prev) => { const next = new Set(prev); pageIds.forEach((id) => next.add(id)); return next; });
    }
  }

  function clearSelection() { setSelected(new Set()); setDeleteConfirm(false); }

  // ── Batch actions ────────────────────────────────────────────────
  async function batchPause() {
    const ids = Array.from(selected);
    try {
      const res = await api.post("/api/v1/services/batch/pause", { ids });
      toast.success(`${res.data.updated} service(s) paused`);
      clearSelection();
      fetchServices();
    } catch {
      toast.error("Failed to pause services");
    }
  }

  async function batchResume() {
    const ids = Array.from(selected);
    try {
      const res = await api.post("/api/v1/services/batch/resume", { ids });
      toast.success(`${res.data.updated} service(s) resumed`);
      clearSelection();
      fetchServices();
    } catch {
      toast.error("Failed to resume services");
    }
  }

  async function batchDelete() {
    const ids = Array.from(selected);
    try {
      const res = await api.post("/api/v1/services/batch/delete", { ids });
      const msg = res.data.skipped > 0
        ? `${res.data.deleted} deleted, ${res.data.skipped} skipped (not authorized)`
        : `${res.data.deleted} service(s) deleted`;
      toast.success(msg);
      clearSelection();
      fetchServices();
    } catch {
      toast.error("Failed to delete services");
    }
  }

  async function batchConfig(config: Record<string, number>) {
    const ids = Array.from(selected);
    try {
      const res = await api.post("/api/v1/services/batch/config", { ids, ...config });
      toast.success(`Config applied to ${res.data.updated} service(s)`);
      setBulkConfigOpen(false);
      clearSelection();
      fetchServices();
    } catch {
      toast.error("Failed to apply config");
    }
  }

  // ── Render ───────────────────────────────────────────────────────
  return (
    <div className="space-y-4">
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
              className={`p-1.5 rounded-md transition-colors ${viewMode === "grid" ? "bg-surface text-secondary shadow-sm" : "text-secondary-light hover:text-secondary"}`}
              title="Grid view"
            >
              <IconLayoutGrid size={15} stroke={1.5} />
            </button>
            <button
              onClick={() => setViewMode("list")}
              className={`p-1.5 rounded-md transition-colors ${viewMode === "list" ? "bg-surface text-secondary shadow-sm" : "text-secondary-light hover:text-secondary"}`}
              title="List view"
            >
              <IconList size={15} stroke={1.5} />
            </button>
          </div>
          <button
            onClick={() => setManageGroupsOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 text-sm rounded-lg border border-neutral-medium text-secondary hover:bg-neutral-light transition-colors"
            title="Manage groups"
          >
            <IconFolders size={15} stroke={1.5} />
            Groups
          </button>
          <button
            onClick={() => setImportOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 text-sm rounded-lg border border-neutral-medium text-secondary hover:bg-neutral-light transition-colors"
            title="Import services from CSV or JSON"
          >
            <IconUpload size={15} stroke={1.5} />
            Import
          </button>
          <button
            onClick={openCreate}
            className="px-4 py-2 text-sm bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors"
          >
            + New Service
          </button>
        </div>
      </div>

      {/* SEARCH + FILTERS */}
      <div className="flex flex-col gap-2">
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
                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${activeTag === null ? "bg-primary text-white" : "bg-neutral-light text-secondary hover:bg-neutral-medium"}`}
              >
                All
              </button>
              {allTags.map((tag) => (
                <button
                  key={tag}
                  onClick={() => setActiveTag(activeTag === tag ? null : tag)}
                  className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${activeTag === tag ? "bg-primary text-white" : "bg-neutral-light text-secondary hover:bg-neutral-medium"}`}
                >
                  {tag}
                </button>
              ))}
            </div>
          )}
        </div>
        {groups.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setActiveGroupId(null)}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${activeGroupId === null ? "bg-primary text-white" : "bg-neutral-light text-secondary hover:bg-neutral-medium"}`}
            >
              All groups
            </button>
            {groups.map((g) => (
              <button
                key={g.id}
                onClick={() => setActiveGroupId(activeGroupId === g.id ? null : g.id)}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-colors ${activeGroupId === g.id ? "bg-primary text-white" : "bg-neutral-light text-secondary hover:bg-neutral-medium"}`}
              >
                <span
                  className="w-2 h-2 rounded-full flex-shrink-0"
                  style={{ backgroundColor: activeGroupId === g.id ? "white" : groupColor(g.id) }}
                />
                {g.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* BATCH ACTION BAR */}
      {selected.size > 0 && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-primary/8 border border-primary/20 text-sm flex-wrap">
          <Checkbox
            checked={allPageSelected}
            indeterminate={somePageSelected}
            onChange={togglePageSelection}
          />
          <span className="font-medium text-primary">{selected.size} selected</span>
          <button onClick={togglePageSelection} className="text-xs text-secondary-light hover:text-secondary transition-colors">
            {allPageSelected ? "Deselect page" : `Select all ${paginated.length} on page`}
          </button>

          <div className="flex-1" />

          {!deleteConfirm ? (
            <>
              <button
                onClick={batchPause}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface border border-neutral-medium text-secondary text-xs font-medium hover:bg-surface-hover transition-colors"
              >
                <IconPlayerPause size={13} /> Pause
              </button>
              <button
                onClick={batchResume}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface border border-neutral-medium text-secondary text-xs font-medium hover:bg-surface-hover transition-colors"
              >
                <IconPlayerPlay size={13} /> Resume
              </button>
              <button
                onClick={() => setBulkConfigOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface border border-neutral-medium text-secondary text-xs font-medium hover:bg-surface-hover transition-colors"
              >
                <IconSettings size={13} /> Configure
              </button>
              <button
                onClick={() => setDeleteConfirm(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-error/10 border border-error/20 text-error text-xs font-medium hover:bg-error/15 transition-colors"
              >
                <IconTrash size={13} /> Delete
              </button>
            </>
          ) : (
            <>
              <span className="text-xs text-error font-medium">Delete {selected.size} service(s)?</span>
              <button
                onClick={batchDelete}
                className="px-3 py-1.5 rounded-lg bg-error text-white text-xs font-medium hover:bg-error/90 transition-colors"
              >
                Confirm
              </button>
              <button
                onClick={() => setDeleteConfirm(false)}
                className="px-3 py-1.5 rounded-lg bg-surface border border-neutral-medium text-secondary text-xs hover:bg-surface-hover transition-colors"
              >
                Cancel
              </button>
            </>
          )}

          <button
            onClick={clearSelection}
            className="p-1 rounded-md text-secondary-light hover:text-secondary hover:bg-surface-hover transition-colors ml-1"
            title="Clear selection"
          >
            <IconX size={14} />
          </button>
        </div>
      )}

      {/* CONTENT */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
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
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
          <div className="p-4 rounded-2xl bg-neutral-light">
            <IconServer size={32} className="text-secondary-light" stroke={1.5} />
          </div>
          <p className="text-base font-medium text-secondary">
            {search ? `No results for "${search}"` : activeTag ? `No services tagged "${activeTag}"` : "No services found"}
          </p>
          <p className="text-sm text-secondary-light">Try adjusting your search or filters.</p>
          {(search || activeTag || activeGroupId) && (
            <button
              onClick={() => { setSearch(""); setActiveTag(null); setActiveGroupId(null); }}
              className="px-4 py-2 rounded-lg border border-neutral-medium bg-surface text-secondary text-sm hover:bg-surface-hover transition-colors"
            >
              Clear filters
            </button>
          )}
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {paginated.map((service) => (
            <ServiceCard
              key={service.id}
              service={service}
              selected={selected.has(service.id)}
              onToggleSelect={() => toggleSelect(service.id)}
              isFavorite={favorites.has(service.id)}
              onToggleFavorite={() => toggleFavorite(service.id)}
            />
          ))}
        </div>
      ) : (
        <ServiceList
          services={paginated}
          selected={selected}
          onToggleSelect={toggleSelect}
          allPageSelected={allPageSelected}
          somePageSelected={somePageSelected}
          onToggleAll={togglePageSelection}
          favorites={favorites}
          onToggleFavorite={toggleFavorite}
        />
      )}

      {/* PAGINATION */}
      {!loading && totalPages > 1 && (
        <div className="flex items-center justify-center gap-1.5">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={currentPage === 1}
            className="flex items-center gap-1 px-3 py-1.5 text-sm rounded-lg bg-neutral-light text-secondary hover:bg-neutral-medium disabled:opacity-30 transition-colors"
          >
            <IconChevronLeft size={14} stroke={2} />
            Prev
          </button>
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              onClick={() => setPage(p)}
              className={`w-8 h-8 text-sm rounded-lg transition-colors font-medium ${p === currentPage ? "bg-primary text-white shadow-sm" : "bg-neutral-light text-secondary hover:bg-neutral-medium"}`}
            >
              {p}
            </button>
          ))}
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage === totalPages}
            className="flex items-center gap-1 px-3 py-1.5 text-sm rounded-lg bg-neutral-light text-secondary hover:bg-neutral-medium disabled:opacity-30 transition-colors"
          >
            Next
            <IconChevronRight size={14} stroke={2} />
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

      <BulkConfigModal
        isOpen={bulkConfigOpen}
        count={selected.size}
        onClose={() => setBulkConfigOpen(false)}
        onApply={batchConfig}
      />

      <ManageGroupsModal
        isOpen={manageGroupsOpen}
        onClose={() => setManageGroupsOpen(false)}
        onGroupsChanged={() => { fetchGroups(); fetchServices(); }}
      />

      <ImportServicesModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={() => { fetchServices(); toast.success("Services imported"); }}
      />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// LIST VIEW (table)
// ─────────────────────────────────────────────────────────────────
function ServiceList({
  services,
  selected,
  onToggleSelect,
  allPageSelected,
  somePageSelected,
  onToggleAll,
  favorites = new Set<number>(),
  onToggleFavorite,
}: {
  services: Service[];
  selected: Set<number>;
  onToggleSelect: (id: number) => void;
  allPageSelected: boolean;
  somePageSelected: boolean;
  onToggleAll: () => void;
  favorites?: Set<number>;
  onToggleFavorite?: (id: number) => void;
}) {
  const navigate = useNavigate();

  return (
    <div className="rounded-xl border border-neutral-medium overflow-hidden">
      {/* header */}
      <div className="grid grid-cols-[auto_auto_1fr_auto_auto_auto] items-center gap-4 px-4 py-2 bg-neutral-light border-b border-neutral-medium">
        <Checkbox
          checked={allPageSelected}
          indeterminate={somePageSelected}
          onChange={onToggleAll}
        />
        <span className="w-4" />
        <span className="text-xs font-medium text-secondary-light uppercase tracking-wide">Service</span>
        <span className="text-xs font-medium text-secondary-light uppercase tracking-wide w-20 text-right">Latency</span>
        <span className="text-xs font-medium text-secondary-light uppercase tracking-wide w-24 text-right">Last check</span>
        <span className="text-xs font-medium text-secondary-light uppercase tracking-wide w-24 text-right">Status</span>
      </div>

      {services.map((service, i) => {
        const cfg    = statusConfig[service.status] ?? statusConfig.PAUSED;
        const latency  = service.latency != null ? `${service.latency}ms` : "—";
        const lastCheck = service.lastCheck
          ? new Date(service.lastCheck).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo" })
          : "—";

        const sslDays = service.ssl_expires_at
          ? Math.ceil((new Date(service.ssl_expires_at).getTime() - Date.now()) / 86400000)
          : null;
        const showSsl  = sslDays !== null && sslDays <= 30;
        const sslColor = sslDays !== null && sslDays <= 7 ? "bg-error/15 text-error" : "bg-warning/15 text-warning";
        const isSelected = selected.has(service.id);
        const isFav = favorites.has(service.id);

        return (
          <div
            key={service.id}
            onClick={() => navigate(`/service-details/${service.id}`)}
            className={`grid grid-cols-[auto_auto_1fr_auto_auto_auto] items-center gap-4 px-4 py-3 cursor-pointer transition-colors
              ${isSelected ? "bg-primary/5" : "hover:bg-surface-hover"}
              ${i !== services.length - 1 ? "border-b border-neutral-medium" : ""}`}
          >
            <div onClick={(e) => { e.stopPropagation(); }}>
              <Checkbox
                checked={isSelected}
                onChange={() => onToggleSelect(service.id)}
              />
            </div>
            <button
              onClick={(e) => { e.stopPropagation(); onToggleFavorite?.(service.id); }}
              className={`flex-shrink-0 transition-colors ${isFav ? "text-warning" : "text-secondary-light/30 hover:text-warning/70"}`}
              aria-label={isFav ? "Unpin" : "Pin"}
            >
              {isFav ? <IconStarFilled size={14} /> : <IconStar size={14} />}
            </button>

            <div className="flex items-center gap-3 min-w-0">
              <span className={`w-2 h-2 flex-shrink-0 rounded-full ${cfg.dot}`} />
              <div className="min-w-0">
                <p className="text-sm font-medium text-secondary truncate">{service.name}</p>
                <p className="text-xs text-secondary-light truncate">{service.url}</p>
                {(service.group_name || (service.tags && service.tags.length > 0) || showSsl || service.sla_target != null) && (
                  <div className="flex flex-wrap gap-1 mt-1">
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
                    {service.tags && service.tags.slice(0, 3).map((tag) => (
                      <span key={tag} className="px-1.5 py-0.5 rounded text-xs bg-primary/10 text-primary">{tag}</span>
                    ))}
                    {service.tags && service.tags.length > 3 && (
                      <span className="text-xs text-secondary-light">+{service.tags.length - 3}</span>
                    )}
                    {showSsl && (
                      <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${sslColor}`}>
                        SSL {sslDays}d
                      </span>
                    )}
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
