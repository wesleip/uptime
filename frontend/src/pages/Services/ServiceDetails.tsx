import { useEffect, useState, useCallback, useRef, useMemo } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Edit,
  Delete,
  Resumed,
  ServiceResumed,
  ServicePaused,
  Start,
  Down,
  Up,
  Stop,
} from "../../components/icons/StatusIcons";
import api from "../../services/api";
import { groupColor } from "../../utils/groupColor";
import { useFavorites } from "../../hooks/useFavorites";
import { IconStar, IconStarFilled, IconCopy } from "@tabler/icons-react";

const API_BASE = (api.defaults.baseURL ?? "http://localhost:8000").replace(/\/$/, "");
import { useTheme } from "../../contexts/ThemeContext";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

type ServiceStatus = "UP" | "DOWN" | "DEGRADED" | "PAUSED" | "MAINTENANCE";

function ConfigField({
  label, unit, hint, value, disabled, min, max, onChange,
}: {
  label: string; unit: string; hint: string;
  value: number; disabled: boolean;
  min: number; max: number;
  onChange: (v: number) => void;
}) {
  const [raw, setRaw] = useState(String(value));

  useEffect(() => {
    setRaw(String(value));
  }, [value]);

  return (
    <div>
      <div className="flex items-baseline gap-1 mb-1">
        <span className="text-xs font-medium text-secondary">{label}</span>
        <span className="text-xs text-secondary-light">({unit})</span>
      </div>
      <input
        type="number"
        value={raw}
        min={min}
        max={max}
        disabled={disabled}
        onChange={(e) => {
          setRaw(e.target.value);
          const n = parseInt(e.target.value, 10);
          if (!isNaN(n) && e.target.value !== "") onChange(n);
        }}
        onBlur={() => {
          const n = parseInt(raw, 10);
          const clamped = isNaN(n) ? value : Math.min(max, Math.max(min, n));
          onChange(clamped);
          setRaw(String(clamped));
        }}
        className="w-full p-2 text-sm rounded-md bg-neutral-light text-secondary focus:outline-none focus:ring-1 focus:ring-primary/40 disabled:opacity-50 disabled:cursor-not-allowed"
      />
      <p className="mt-1 text-xs text-secondary-light">{hint}</p>
    </div>
  );
}
function TagEditor({ tags, onChange }: { tags: string[]; onChange: (tags: string[]) => void }) {
  const [input, setInput] = useState("");

  function addTag(raw: string) {
    const tag = raw.trim().replace(/,+$/, "").trim();
    if (tag && !tags.includes(tag)) onChange([...tags, tag]);
    setInput("");
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addTag(input);
    } else if (e.key === "Backspace" && input === "" && tags.length > 0) {
      onChange(tags.slice(0, -1));
    }
  }

  return (
    <div className="flex flex-wrap gap-1.5 p-2 rounded-md bg-neutral-light min-h-[38px] items-center focus-within:ring-1 focus-within:ring-primary/40">
      {tags.map((tag) => (
        <span key={tag} className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-primary/10 text-primary text-xs">
          {tag}
          <button
            type="button"
            onClick={() => onChange(tags.filter((t) => t !== tag))}
            className="hover:text-error transition-colors leading-none"
          >
            ×
          </button>
        </span>
      ))}
      <input
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={() => input.trim() && addTag(input)}
        placeholder={tags.length === 0 ? "Add tags…" : ""}
        className="flex-1 min-w-[80px] bg-transparent text-secondary text-xs placeholder:text-secondary-light focus:outline-none"
      />
    </div>
  );
}

type SaveState = "idle" | "saving" | "saved" | "error";
type UptimePeriod = "24h" | "7d" | "30d" | "all";

interface ServiceGroup {
  id: number;
  name: string;
  color: string;
}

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
  ssl_expires_at?: string | null;
  domain_expires_at?: string | null;
  monitor_type?: string | null;
  method?: string;
  created_by?: number | null;
  dns_record_type?: string;
  dns_expected_ip?: string | null;
  ssl_alert_threshold?: number;
  notes?: string | null;
  sla_target?: number | null;
  depends_on?: number | null;
  depends_on_name?: string | null;
  is_affected?: boolean;
  heartbeat_token?: string | null;
  last_ping?: string | null;
  last_screenshot_at?: string | null;
}

interface ServiceOption {
  id: number;
  name: string;
}

interface Dependent {
  id: number;
  name: string;
  status: string;
  url: string;
}

interface Incident {
  id: number;
  title: string;
  status: "INVESTIGATING" | "IDENTIFIED" | "MONITORING" | "RESOLVED";
  created_at: string;
  resolved_at: string | null;
  updates: { message: string; timestamp?: string; created_at?: string }[];
}

interface Metric {
  status: ServiceStatus;
  latency: number | null;
  timestamp: string;
}

interface Percentiles {
  p50: number | null;
  p90: number | null;
  p99: number | null;
  count: number;
}

interface Reliability {
  mttr_minutes: number | null;
  mtbf_hours: number | null;
  incidents: number;
}

interface Summary {
  uptime: number;
  totalChecks: number;
  downChecks: number;
  periods?: { "24h": number; "7d": number; "30d": number };
}

interface ServiceConfig {
  check_interval: number | null;
  timeout: number | null;
  max_retries: number | null;
  up_latency: number | null;
  degraded_latency: number | null;
  method: string;
  expected_status_codes: number[];
  keyword: string | null;
  request_headers: Record<string, string>;
  request_body: string | null;
  effective: {
    check_interval: number;
    timeout: number;
    max_retries: number;
    up_latency: number;
    degraded_latency: number;
  };
}

interface ConfigForm {
  check_interval: number | null;
  timeout: number | null;
  max_retries: number | null;
  up_latency: number | null;
  degraded_latency: number | null;
  method: string;
  expected_codes_str: string;
  keyword: string;
  headers_str: string;
  request_body: string;
}

interface MaintenanceWindow {
  id: number;
  service_id: number;
  title: string;
  start_at: string;
  end_at: string;
  reason: string;
  created_at: string;
  active: boolean;
  recurrence_rule?: string | null;
}

function getCurrentUser(): { id: number; role: "admin" | "user" } | null {
  try {
    return JSON.parse(localStorage.getItem("currentUser") || "null");
  } catch {
    return null;
  }
}

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h < 24) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  const d = Math.floor(h / 24);
  const rh = h % 24;
  return rh > 0 ? `${d}d ${rh}h` : `${d}d`;
}

export default function ServiceDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const currentUser = getCurrentUser();

  const [service, setService] = useState<Service | null>(null);
  const [form, setForm] = useState<Service | null>(null);
  const [metrics, setMetrics] = useState<Metric[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [events, setEvents] = useState<any[]>([]);
  const [activePeriod, setActivePeriod] = useState<UptimePeriod>("all");
  const [percentiles, setPercentiles] = useState<Percentiles | null>(null);
  const [reliability, setReliability] = useState<Reliability | null>(null);

  const [isEditing, setIsEditing] = useState(false);
  const isEditingRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const [groups, setGroups] = useState<ServiceGroup[]>([]);
  const [dependents, setDependents] = useState<Dependent[]>([]);
  const [allServices, setAllServices] = useState<ServiceOption[]>([]);

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [screenshotLightbox, setScreenshotLightbox] = useState(false);
  const [screenshotExists, setScreenshotExists] = useState(false);

  const [config, setConfig] = useState<ServiceConfig | null>(null);
  const [configOverride, setConfigOverride] = useState(false);
  const [configForm, setConfigForm] = useState<ConfigForm>({
    check_interval: null,
    timeout: null,
    max_retries: null,
    up_latency: null,
    degraded_latency: null,
    method: "GET",
    expected_codes_str: "",
    keyword: "",
    headers_str: "",
    request_body: "",
  });
  const [configSave, setConfigSave] = useState<SaveState>("idle");

  const [maintenance, setMaintenance] = useState<MaintenanceWindow[]>([]);
  const [showMaintForm, setShowMaintForm] = useState(false);
  const [maintForm, setMaintForm] = useState({ title: "", start_at: "", end_at: "", reason: "", recurrence_rule: "" });
  const [maintSaving, setMaintSaving] = useState(false);

  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [showIncidentForm, setShowIncidentForm] = useState(false);
  const [incidentTitle, setIncidentTitle] = useState("");
  const [incidentSaving, setIncidentSaving] = useState(false);
  const [expandedIncident, setExpandedIncident] = useState<number | null>(null);
  const [updateMsg, setUpdateMsg] = useState<Record<number, string>>({});
  const [exportLoading, setExportLoading] = useState(false);
  const [badgeCopied, setBadgeCopied] = useState<string | null>(null);

  const { dark } = useTheme();
  const isPaused = service?.status === "PAUSED";
  const { favorites, toggle: toggleFavorite } = useFavorites();
  const isFavorite = service ? favorites.has(service.id) : false;

  useEffect(() => {
    isEditingRef.current = isEditing;
  }, [isEditing]);

  const loadAll = useCallback(async () => {
    if (!id) return;
    try {
      const [serviceRes, metricsRes, summaryRes, eventsRes] = await Promise.all([
        api.get(`/api/v1/services/${id}`),
        api.get(`/api/v1/services/${id}/metrics`),
        api.get(`/api/v1/services/${id}/summary`),
        api.get(`/api/v1/services/${id}/events`),
      ]);

      setService(serviceRes.data);
      if (!isEditingRef.current) {
        setForm(serviceRes.data);
      }
      // Check screenshot availability (non-blocking)
      api.get(`/api/v1/services/${id}/screenshot/latest`, { responseType: "blob" })
        .then(() => setScreenshotExists(true))
        .catch(() => setScreenshotExists(false));
      setMetrics(metricsRes.data.checks || []);
      setSummary(summaryRes.data);
      setEvents(eventsRes.data.events || []);
      setLoading(false);
    } catch (error) {
      console.error("Erro ao carregar dados:", error);
    }
  }, [id]);

  useEffect(() => {
    api.get("/api/v1/groups/").then((r) => setGroups(r.data)).catch(() => {});
    api.get("/api/v1/services/").then((r) => {
      setAllServices((r.data.services as any[]).map((s: any) => ({ id: s.id, name: s.name })));
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!id) return;
    api.get(`/api/v1/services/${id}/dependents`).then((r) => {
      setDependents(r.data.dependents || []);
    }).catch(() => {});
  }, [id]);

  useEffect(() => {
    if (!id) return;
    api.get<ServiceConfig>(`/api/v1/services/${id}/config`).then((r) => {
      setConfig(r.data);
      const hasOverride = [
        r.data.check_interval,
        r.data.timeout,
        r.data.max_retries,
        r.data.up_latency,
        r.data.degraded_latency,
      ].some((v) => v !== null);
      setConfigOverride(hasOverride);
      setConfigForm({
        check_interval: r.data.check_interval ?? r.data.effective.check_interval,
        timeout: r.data.timeout ?? r.data.effective.timeout,
        max_retries: r.data.max_retries ?? r.data.effective.max_retries,
        up_latency: r.data.up_latency ?? r.data.effective.up_latency,
        degraded_latency: r.data.degraded_latency ?? r.data.effective.degraded_latency,
        method: r.data.method || "GET",
        expected_codes_str: (r.data.expected_status_codes || []).join(", "),
        keyword: r.data.keyword || "",
        headers_str:
          r.data.request_headers && Object.keys(r.data.request_headers).length > 0
            ? JSON.stringify(r.data.request_headers, null, 2)
            : "",
        request_body: r.data.request_body || "",
      });
    });
  }, [id]);

  useEffect(() => {
    if (!id) return;
    const p = { period: activePeriod };
    api
      .get<Percentiles>(`/api/v1/services/${id}/latency-percentiles`, { params: p })
      .then((r) => setPercentiles(r.data))
      .catch(() => {});
    api
      .get<Reliability>(`/api/v1/services/${id}/reliability`, { params: p })
      .then((r) => setReliability(r.data))
      .catch(() => {});
  }, [id, activePeriod]);

  useEffect(() => {
    if (!id) return;
    api.get(`/api/v1/services/${id}/maintenance`).then((r) => {
      setMaintenance(r.data.windows || []);
    });
  }, [id]);

  useEffect(() => {
    if (!id) return;
    api.get(`/api/v1/services/${id}/incidents`).then((r) => {
      setIncidents(r.data.incidents || []);
    }).catch(() => {});
  }, [id]);

  useEffect(() => {
    loadAll();
    const interval = setInterval(loadAll, 5000);
    return () => clearInterval(interval);
  }, [loadAll]);

  async function handlePause() {
    if (!service) return;
    await api.post(`/api/v1/services/${service.id}/pause`);
    await loadAll();
  }

  async function handleResume() {
    if (!service) return;
    await api.post(`/api/v1/services/${service.id}/resume`);
    await loadAll();
  }

  async function handleDelete() {
    if (!service || !currentUser) return;
    setDeleting(true);
    try {
      await api.delete(`/api/v1/services/${service.id}`);
      navigate("/list-services");
    } finally {
      setDeleting(false);
    }
  }

  async function handleClone() {
    if (!service) return;
    const res = await api.post(`/api/v1/services/${service.id}/clone`);
    navigate(`/service-details/${res.data.id}`);
  }

  async function handleSave() {
    if (!form) return;
    const { id: svcId, ...payload } = form;
    const res = await api.put(`/api/v1/services/${svcId}`, payload);
    setService(res.data);
    setForm(res.data);
    setIsEditing(false);
  }

  async function handleSaveConfig() {
    if (!id) return;
    setConfigSave("saving");
    try {
      let request_headers: Record<string, string> = {};
      if (configForm.headers_str.trim()) {
        try {
          request_headers = JSON.parse(configForm.headers_str);
        } catch {
          // ignore invalid JSON
        }
      }

      const expected_status_codes = configForm.expected_codes_str
        .split(",")
        .map((s) => parseInt(s.trim(), 10))
        .filter((n) => !isNaN(n));

      const payload = {
        check_interval: configOverride ? configForm.check_interval : null,
        timeout: configOverride ? configForm.timeout : null,
        max_retries: configOverride ? configForm.max_retries : null,
        up_latency: configOverride ? configForm.up_latency : null,
        degraded_latency: configOverride ? configForm.degraded_latency : null,
        method: configForm.method,
        expected_status_codes,
        keyword: configForm.keyword || null,
        request_headers,
        request_body: configForm.request_body || null,
      };

      await api.put(`/api/v1/services/${id}/config`, payload);
      const updated = await api.get<ServiceConfig>(`/api/v1/services/${id}/config`);
      setConfig(updated.data);
      setConfigSave("saved");
      setTimeout(() => setConfigSave("idle"), 2000);
    } catch {
      setConfigSave("error");
      setTimeout(() => setConfigSave("idle"), 2500);
    }
  }

  function handleToggleOverride(enabled: boolean) {
    setConfigOverride(enabled);
    if (enabled && config) {
      setConfigForm((prev) => ({
        ...prev,
        check_interval: config.effective.check_interval,
        timeout: config.effective.timeout,
        max_retries: config.effective.max_retries,
        up_latency: config.effective.up_latency,
        degraded_latency: config.effective.degraded_latency,
      }));
    }
  }

  function setTimingField(key: keyof Pick<ConfigForm, "check_interval" | "timeout" | "max_retries" | "up_latency" | "degraded_latency">, value: number) {
    setConfigForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleCreateMaintenance() {
    if (!id || !maintForm.start_at || !maintForm.end_at) return;
    setMaintSaving(true);
    try {
      const payload = {
        ...maintForm,
        recurrence_rule: maintForm.recurrence_rule || null,
      };
      await api.post(`/api/v1/services/${id}/maintenance`, payload);
      const r = await api.get(`/api/v1/services/${id}/maintenance`);
      setMaintenance(r.data.windows || []);
      setShowMaintForm(false);
      setMaintForm({ title: "", start_at: "", end_at: "", reason: "", recurrence_rule: "" });
    } finally {
      setMaintSaving(false);
    }
  }

  async function handleDeleteMaintenance(windowId: number) {
    if (!id) return;
    await api.delete(`/api/v1/services/${id}/maintenance/${windowId}`);
    setMaintenance((prev) => prev.filter((w) => w.id !== windowId));
  }

  async function handleCreateIncident() {
    if (!id || !incidentTitle.trim()) return;
    setIncidentSaving(true);
    try {
      await api.post(`/api/v1/services/${id}/incidents`, { title: incidentTitle.trim() });
      const r = await api.get(`/api/v1/services/${id}/incidents`);
      setIncidents(r.data.incidents || []);
      setIncidentTitle("");
      setShowIncidentForm(false);
    } finally {
      setIncidentSaving(false);
    }
  }

  async function handleIncidentUpdate(incidentId: number, status: Incident["status"]) {
    if (!id) return;
    const message = updateMsg[incidentId] || "";
    await api.post(`/api/v1/services/${id}/incidents/${incidentId}/updates`, { status, message });
    const r = await api.get(`/api/v1/services/${id}/incidents`);
    setIncidents(r.data.incidents || []);
    setUpdateMsg((prev) => ({ ...prev, [incidentId]: "" }));
  }

  async function handleDeleteIncident(incidentId: number) {
    if (!id) return;
    await api.delete(`/api/v1/services/${id}/incidents/${incidentId}`);
    setIncidents((prev) => prev.filter((inc) => inc.id !== incidentId));
  }

  async function handleExport(fmt: "json" | "csv") {
    if (!id) return;
    setExportLoading(true);
    try {
      const r = await api.get(`/api/v1/services/${id}/export?fmt=${fmt}`, { responseType: "blob" });
      const url = URL.createObjectURL(r.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = `service-${id}-checks.${fmt}`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExportLoading(false);
    }
  }

  const badgeUrl = useMemo(
    () => (service ? `${API_BASE}/api/v1/public/badge/${service.id}` : ""),
    [service]
  );

  function copyBadge(key: string, text: string) {
    navigator.clipboard.writeText(text).then(() => {
      setBadgeCopied(key);
      setTimeout(() => setBadgeCopied(null), 2000);
    });
  }

  const chartData = isPaused
    ? []
    : metrics.map((m) => ({
        time: new Date(m.timestamp).toLocaleTimeString(),
        latency: m.latency ?? 0,
      }));

  const histogramData = useMemo(() => {
    const values = metrics
      .map((m) => m.latency)
      .filter((v): v is number => v != null && v >= 0);
    if (values.length < 2) return [];

    const upThreshold = config?.effective.up_latency ?? 200;
    const degradedThreshold = config?.effective.degraded_latency ?? 800;

    // Use 99th-percentile as ceiling to avoid outliers stretching buckets
    const sorted = [...values].sort((a, b) => a - b);
    const p99idx = Math.min(Math.floor(sorted.length * 0.99), sorted.length - 1);
    const ceiling = sorted[p99idx] || sorted[sorted.length - 1];

    const N = 8;
    const step = ceiling / N || 1;

    const buckets = Array.from({ length: N }, (_, i) => {
      const lo = i * step;
      const hi = (i + 1) * step;
      const mid = (lo + hi) / 2;
      const label = lo < 1000
        ? `${Math.round(lo)}–${Math.round(hi)}`
        : `${(lo / 1000).toFixed(1)}–${(hi / 1000).toFixed(1)}s`;
      const color =
        mid <= upThreshold ? "#22c55e" :
        mid <= degradedThreshold ? "#f59e0b" : "#ef4444";
      return { label, lo, hi, count: 0, color };
    });

    for (const v of values) {
      const idx = Math.min(Math.floor(v / step), N - 1);
      buckets[idx].count++;
    }

    return buckets;
  }, [metrics, config]);

  const latency = service?.latency != null ? `${service.latency}ms` : "—";

  const lastCheck = service?.lastCheck
    ? new Date(service.lastCheck).toLocaleTimeString()
    : "—";

  const formatDate = (date?: string | null) => {
    if (!date) return "—";
    const safeDate =
      date.endsWith("Z") || date.includes("+") ? new Date(date) : new Date(date + "Z");
    return new Intl.DateTimeFormat("pt-BR", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "America/Sao_Paulo",
    }).format(safeDate);
  };

  const sslDaysLeft = (() => {
    if (!service?.ssl_expires_at) return null;
    return Math.ceil(
      (new Date(service.ssl_expires_at).getTime() - Date.now()) / 86400000
    );
  })();

  const domainDaysLeft = (() => {
    if (!service?.domain_expires_at) return null;
    return Math.ceil(
      (new Date(service.domain_expires_at).getTime() - Date.now()) / 86400000
    );
  })();

  const periodUptime = (() => {
    if (!summary) return null;
    if (activePeriod === "all") return summary.uptime;
    return summary.periods?.[activePeriod] ?? summary.uptime;
  })();

  const mapEvent = (event: any) => {
    switch (event.type) {
      case "STARTED":
        return { label: "Monitoring started", icon: <Start /> };
      case "PAUSED":
        return { label: "Monitoring paused", icon: <Stop /> };
      case "RESUMED":
        return { label: "Monitoring resumed", icon: <Resumed /> };
      case "MAINTENANCE":
        return { label: "Entered maintenance window", icon: <Stop className="w-5 h-5 text-blue-400" /> };
      case "DOWN":
        return { label: "Service went DOWN", icon: <Down /> };
      case "UP":
        return {
          label: event.metadata?.duration
            ? `Recovered after ${Math.round(event.metadata.duration / 60)} min`
            : "Service recovered",
          icon: <Up />,
        };
      default:
        return null;
    }
  };

  const statusColorMap: Record<string, string> = {
    UP: "text-green-500",
    DOWN: "text-red-500",
    DEGRADED: "text-yellow-500",
    PAUSED: "text-gray-500",
    MAINTENANCE: "text-blue-500",
  };

  if (loading && !service) {
    return <div className="p-6 text-secondary-light">Loading service...</div>;
  }

  if (!service) {
    return (
      <div className="p-6 text-secondary-light">
        Serviço não encontrado.
        <button onClick={() => navigate("/list-services")} className="block mt-4 text-primary underline">
          Voltar
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0">
          <h1 className="text-xl font-semibold text-secondary">{service.name}</h1>
          <p className="text-sm text-secondary-light">{service.url}</p>

          {(service.group_name || (service.tags && service.tags.length > 0)) && (
            <div className="flex flex-wrap gap-1 mt-2">
              {service.group_name && (
                <span
                  className="px-2 py-0.5 rounded text-xs font-medium text-white/90"
                  style={{ backgroundColor: groupColor(service.group_id ?? 0) }}
                >
                  {service.group_name}
                </span>
              )}
              {service.tags && service.tags.map((tag) => (
                <span key={tag} className="px-2 py-0.5 rounded text-xs bg-primary/10 text-primary">
                  {tag}
                </span>
              ))}
            </div>
          )}

          {service.notes && (
            <p className="mt-2 text-sm text-secondary-light whitespace-pre-wrap">{service.notes}</p>
          )}

          {service.is_affected && (
            <span className="inline-block mt-2 mr-1 px-2 py-1 text-xs rounded-md bg-orange-500/10 text-orange-500 font-medium">
              AFFECTED — parent service is down
            </span>
          )}
          {isPaused && (
            <span className="inline-block mt-2 px-2 py-1 text-xs rounded-md bg-warning/10 text-warning">
              Monitoring paused
            </span>
          )}
        </div>

        <div className="flex gap-2 ml-4 flex-wrap justify-end">
          <button
            onClick={() => service && toggleFavorite(service.id)}
            className={`p-2 rounded-lg border transition-colors ${
              isFavorite
                ? "bg-warning/10 border-warning/30 text-warning hover:bg-warning/20"
                : "bg-neutral-light border-neutral-medium text-secondary-light hover:text-warning hover:border-warning/40"
            }`}
            aria-label={isFavorite ? "Unpin service" : "Pin service"}
          >
            {isFavorite ? <IconStarFilled size={16} /> : <IconStar size={16} />}
          </button>

          <div className="relative group">
            <button
              disabled={exportLoading}
              className="p-2 rounded-lg bg-neutral-light border border-neutral-medium text-secondary-light hover:text-secondary hover:bg-neutral-medium transition-colors text-xs font-medium px-3"
            >
              Export
            </button>
            <div className="absolute right-0 top-full mt-1 w-28 bg-surface border border-neutral-medium rounded-lg shadow-lg z-10 hidden group-hover:block">
              <button
                onClick={() => handleExport("json")}
                className="w-full text-left px-3 py-2 text-xs text-secondary hover:bg-neutral-light transition-colors rounded-t-lg"
              >
                JSON
              </button>
              <button
                onClick={() => handleExport("csv")}
                className="w-full text-left px-3 py-2 text-xs text-secondary hover:bg-neutral-light transition-colors rounded-b-lg"
              >
                CSV
              </button>
            </div>
          </div>

          <button
            onClick={() => setIsEditing((p) => !p)}
            title={isEditing ? "Cancel edit" : "Edit service"}
            className={`p-2 rounded-lg border transition-colors ${
              isEditing
                ? "bg-primary/10 border-primary/30 text-primary"
                : "bg-neutral-light border-neutral-medium text-secondary-light hover:text-secondary hover:bg-neutral-medium"
            }`}
          >
            <Edit className="w-5 h-5" />
          </button>

          {currentUser?.role === "admin" && (
            <button
              onClick={handleClone}
              title="Clone service"
              className="p-2 rounded-lg border border-neutral-medium bg-neutral-light text-secondary-light hover:text-secondary hover:bg-neutral-medium transition-colors"
            >
              <IconCopy size={20} stroke={1.5} />
            </button>
          )}

          {isPaused ? (
            <button onClick={handleResume} className="p-2 rounded-lg bg-success text-white hover:bg-primary-dark transition-colors">
              <ServiceResumed />
            </button>
          ) : (
            <button onClick={handlePause} className="p-2 rounded-lg bg-warning text-white hover:opacity-90 transition-colors">
              <ServicePaused />
            </button>
          )}

          {(currentUser?.role === "admin" || service?.created_by === currentUser?.id) && (
            <button
              onClick={() => setShowDeleteConfirm(true)}
              className="p-2 rounded-lg bg-error/80 text-white hover:bg-error transition-colors"
            >
              <Delete />
            </button>
          )}
        </div>
      </div>

      {/* EDIT CARD */}
      {isEditing && form && (
        <div className="bg-surface border border-neutral-medium rounded-xl p-5">
          <p className="text-sm font-semibold text-secondary mb-4">Edit Service</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

            {/* Name */}
            <div className="sm:col-span-2">
              <label className="text-xs font-medium text-secondary-light mb-1 block">Name</label>
              <input
                value={form.name}
                onChange={(e) => setForm((p) => p ? { ...p, name: e.target.value } : p)}
                className="w-full px-3 py-2 rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40 text-sm"
              />
            </div>

            {/* Endpoint */}
            <div className="sm:col-span-2">
              <label className="text-xs font-medium text-secondary-light mb-1 block">Endpoint</label>
              <input
                value={form.url}
                onChange={(e) => setForm((p) => p ? { ...p, url: e.target.value } : p)}
                className="w-full px-3 py-2 rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40 text-sm"
              />
            </div>

            {/* Tags */}
            <div className="sm:col-span-2">
              <label className="text-xs font-medium text-secondary-light mb-1 block">Tags</label>
              <TagEditor
                tags={form.tags ?? []}
                onChange={(tags) => setForm((p) => (p ? { ...p, tags } : p))}
              />
            </div>

            {/* Group */}
            {groups.length > 0 && (
              <div>
                <label className="text-xs font-medium text-secondary-light mb-1 block">Group</label>
                <select
                  value={form.group_id ?? ""}
                  onChange={(e) => setForm((p) => p ? { ...p, group_id: e.target.value ? Number(e.target.value) : null } : p)}
                  className="w-full px-3 py-2 rounded-lg bg-neutral-light text-secondary focus:outline-none focus:ring-1 focus:ring-primary/40 text-sm"
                >
                  <option value="">— No group —</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>{g.name}</option>
                  ))}
                </select>
              </div>
            )}

            {/* Depends on */}
            {allServices.filter((s) => s.id !== service.id).length > 0 && (
              <div>
                <label className="text-xs font-medium text-secondary-light mb-1 block">Depends on</label>
                <select
                  value={form.depends_on ?? ""}
                  onChange={(e) => setForm((p) => p ? { ...p, depends_on: e.target.value ? Number(e.target.value) : null } : p)}
                  className="w-full px-3 py-2 rounded-lg bg-neutral-light text-secondary focus:outline-none focus:ring-1 focus:ring-primary/40 text-sm"
                >
                  <option value="">— None —</option>
                  {allServices.filter((s) => s.id !== service.id).map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
            )}

            {/* SLA target */}
            <div>
              <label className="text-xs font-medium text-secondary-light mb-1 block">
                SLA target % <span className="font-normal opacity-60">(e.g. 99.9)</span>
              </label>
              <input
                type="number" min={0} max={100} step={0.01}
                value={form.sla_target ?? ""}
                onChange={(e) =>
                  setForm((p) => p ? { ...p, sla_target: e.target.value !== "" ? Math.min(100, Math.max(0, parseFloat(e.target.value))) : null } : p)
                }
                placeholder="99.9"
                className="w-full px-3 py-2 rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40 text-sm"
              />
            </div>

            {/* SSL threshold */}
            {form.url?.startsWith("https://") && (
              <div>
                <label className="text-xs font-medium text-secondary-light mb-1 block">
                  SSL alert threshold <span className="font-normal opacity-60">(days)</span>
                </label>
                <input
                  type="number" min={1} max={365}
                  value={form.ssl_alert_threshold ?? 30}
                  onChange={(e) => setForm((p) => p ? { ...p, ssl_alert_threshold: Number(e.target.value) || 30 } : p)}
                  className="w-full px-3 py-2 rounded-lg bg-neutral-light text-secondary focus:outline-none focus:ring-1 focus:ring-primary/40 text-sm"
                />
              </div>
            )}

            {/* DNS fields */}
            {form.monitor_type === "DNS" && (
              <>
                <div>
                  <label className="text-xs font-medium text-secondary-light mb-1 block">Record type</label>
                  <div className="flex gap-1.5">
                    {["A", "AAAA"].map((rt) => (
                      <button
                        key={rt} type="button"
                        onClick={() => setForm((p) => p ? { ...p, dns_record_type: rt } : p)}
                        className={`px-3 py-1.5 text-xs rounded-lg border font-medium transition-colors
                          ${(form.dns_record_type || "A") === rt
                            ? "border-primary bg-primary/5 text-primary"
                            : "border-neutral-medium text-secondary-light hover:bg-neutral-light"}`}
                      >
                        {rt}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="text-xs font-medium text-secondary-light mb-1 block">Expected IP <span className="font-normal opacity-60">(optional)</span></label>
                  <input
                    value={form.dns_expected_ip || ""}
                    onChange={(e) => setForm((p) => p ? { ...p, dns_expected_ip: e.target.value || null } : p)}
                    placeholder="e.g. 192.0.2.1"
                    className="w-full px-3 py-2 rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40 text-sm"
                  />
                </div>
              </>
            )}

            {/* Notes */}
            <div className="sm:col-span-2">
              <label className="text-xs font-medium text-secondary-light mb-1 block">
                Notes <span className="font-normal opacity-60">(optional context)</span>
              </label>
              <textarea
                value={form.notes || ""}
                onChange={(e) => setForm((p) => p ? { ...p, notes: e.target.value || null } : p)}
                rows={3}
                placeholder="Responsible team, runbook link…"
                className="w-full px-3 py-2 rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40 text-sm resize-none"
              />
            </div>

          </div>

          <div className="flex gap-2 mt-5 pt-4 border-t border-neutral-medium">
            <button
              onClick={handleSave}
              className="px-4 py-2 text-sm rounded-lg bg-primary text-white font-medium hover:bg-primary-dark transition-colors"
            >
              Save changes
            </button>
            <button
              onClick={() => { setIsEditing(false); setForm(service); }}
              className="px-4 py-2 text-sm rounded-lg border border-neutral-medium text-secondary hover:bg-neutral-light transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* DEPENDENCIES */}
      {(service.depends_on_name || dependents.length > 0) && (
        <div className="bg-surface border border-neutral-medium rounded-xl p-4">
          <p className="text-sm font-medium text-secondary mb-3">Dependencies</p>
          <div className="flex flex-col sm:flex-row items-start gap-4">
            {/* Parent */}
            {service.depends_on_name && (
              <div className="flex-1 min-w-0">
                <p className="text-xs text-secondary-light mb-1.5 uppercase tracking-wide">Depends on</p>
                <button
                  onClick={() => navigate(`/service-details/${service.depends_on}`)}
                  className="w-full text-left flex items-center gap-2 px-3 py-2 rounded-lg border border-neutral-medium hover:bg-surface-hover transition-colors"
                >
                  <span className="text-sm font-medium text-secondary truncate">{service.depends_on_name}</span>
                  {service.is_affected && (
                    <span className="ml-auto flex-shrink-0 px-1.5 py-0.5 rounded text-[10px] font-bold bg-error/10 text-error">DOWN</span>
                  )}
                </button>
              </div>
            )}

            {/* Arrow connector */}
            {service.depends_on_name && dependents.length > 0 && (
              <div className="hidden sm:flex items-center self-center pt-6">
                <svg className="w-5 h-5 text-secondary-light" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                </svg>
              </div>
            )}

            {/* Dependents */}
            {dependents.length > 0 && (
              <div className="flex-1 min-w-0">
                <p className="text-xs text-secondary-light mb-1.5 uppercase tracking-wide">
                  Depended on by ({dependents.length})
                </p>
                <div className="space-y-1.5">
                  {dependents.map((d) => {
                    const depCfg = {
                      UP: "bg-success/10 text-success",
                      DOWN: "bg-error/10 text-error",
                      DEGRADED: "bg-warning/10 text-warning",
                      PAUSED: "bg-neutral-light text-secondary-light",
                      MAINTENANCE: "bg-blue-500/15 text-blue-500",
                      AFFECTED: "bg-orange-500/15 text-orange-500",
                    }[d.status] ?? "bg-neutral-light text-secondary-light";
                    return (
                      <button
                        key={d.id}
                        onClick={() => navigate(`/service-details/${d.id}`)}
                        className="w-full text-left flex items-center gap-2 px-3 py-2 rounded-lg border border-neutral-medium hover:bg-surface-hover transition-colors"
                      >
                        <span className="text-sm font-medium text-secondary truncate flex-1">{d.name}</span>
                        <span className={`flex-shrink-0 px-1.5 py-0.5 rounded text-[10px] font-bold ${depCfg}`}>
                          {d.status}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* FAILURE SCREENSHOT */}
      {screenshotExists && (
        <div className="bg-surface border border-neutral-medium rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-medium text-secondary">Last failure screenshot</p>
            {service?.last_screenshot_at && (
              <span className="text-xs text-secondary-light">
                {new Date(service.last_screenshot_at).toLocaleString()}
              </span>
            )}
          </div>
          <button
            onClick={() => setScreenshotLightbox(true)}
            className="block w-full rounded-lg overflow-hidden border border-neutral-medium hover:border-primary/40 transition-colors"
            title="Click to enlarge"
          >
            <img
              src={`${API_BASE}/api/v1/services/${service?.id}/screenshot/latest`}
              alt="Failure screenshot"
              className="w-full object-cover max-h-48 object-top"
              onError={() => setScreenshotExists(false)}
            />
          </button>
          <p className="text-xs text-secondary-light mt-2">Click to enlarge</p>
        </div>
      )}

      {/* SCREENSHOT LIGHTBOX */}
      {screenshotLightbox && service && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setScreenshotLightbox(false)}
        >
          <div className="relative max-w-5xl w-full" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setScreenshotLightbox(false)}
              className="absolute -top-8 right-0 text-white text-sm hover:underline"
            >
              Close
            </button>
            <img
              src={`${API_BASE}/api/v1/services/${service.id}/screenshot/latest`}
              alt="Failure screenshot (full)"
              className="w-full rounded-lg shadow-2xl"
            />
          </div>
        </div>
      )}

      {/* LATENCY CHART */}
      {!isPaused && (
        <div className="bg-surface border border-neutral-medium rounded-xl p-4">
          <p className="text-md text-secondary mb-3">Latency (real-time)</p>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={chartData}>
              <XAxis dataKey="time" hide />
              <YAxis tick={{ fill: dark ? "#94a3b8" : "#64748b", fontSize: 11 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: dark ? "#1e293b" : "#ffffff",
                  border: `1px solid ${dark ? "#334155" : "#e2e8f0"}`,
                  borderRadius: "8px",
                  color: dark ? "#e2e8f0" : "#0f172a",
                  fontSize: "12px",
                }}
              />
              <Line type="monotone" dataKey="latency" stroke="#22c55e" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* RESPONSE TIME HISTOGRAM */}
      {!isPaused && histogramData.length > 0 && (
        <div className="bg-surface border border-neutral-medium rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <p className="text-md text-secondary">Response time distribution</p>
            <div className="flex items-center gap-3 text-[10px] text-secondary-light">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-sm bg-success inline-block" />
                UP zone
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-sm bg-warning inline-block" />
                DEGRADED
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-sm bg-error inline-block" />
                DOWN zone
              </span>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={histogramData} barCategoryGap="10%">
              <XAxis
                dataKey="label"
                tick={{ fill: dark ? "#94a3b8" : "#64748b", fontSize: 10 }}
                interval={0}
                angle={-30}
                textAnchor="end"
                height={44}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: dark ? "#94a3b8" : "#64748b", fontSize: 11 }}
                width={28}
              />
              <Tooltip
                cursor={{ fill: dark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.04)" }}
                contentStyle={{
                  backgroundColor: dark ? "#1e293b" : "#ffffff",
                  border: `1px solid ${dark ? "#334155" : "#e2e8f0"}`,
                  borderRadius: "8px",
                  color: dark ? "#e2e8f0" : "#0f172a",
                  fontSize: "12px",
                }}
                formatter={(value) => [`${value} checks`, "Count"]}
              />
              <Bar dataKey="count" radius={[3, 3, 0, 0]}>
                {histogramData.map((entry, i) => (
                  <Cell key={i} fill={entry.color} fillOpacity={0.85} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* SUMMARY + DETAILS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {!isPaused && (
          <div className="bg-surface border border-neutral-medium rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <p className="text-md text-secondary">Uptime</p>
              <div className="flex gap-1">
                {(["24h", "7d", "30d", "all"] as UptimePeriod[]).map((p) => (
                  <button
                    key={p}
                    onClick={() => setActivePeriod(p)}
                    className={`px-2 py-0.5 rounded text-xs font-medium transition-colors ${
                      activePeriod === p
                        ? "bg-primary text-white"
                        : "bg-neutral-light text-secondary-light hover:bg-neutral-medium"
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div className="text-sm text-secondary-light space-y-1">
              <p>
                <span className="text-secondary">Uptime ({activePeriod}):</span>{" "}
                <span className="font-semibold text-secondary">
                  {periodUptime !== null ? `${periodUptime}%` : "—"}
                </span>
              </p>
              <p>
                <span className="text-secondary">Total checks:</span>{" "}
                {summary?.totalChecks ?? "—"}
              </p>
              <p>
                <span className="text-secondary">Down events:</span>{" "}
                {summary?.downChecks ?? "—"}
              </p>
            </div>

            {percentiles && (
              <div className="mt-4 pt-3 border-t border-neutral-medium">
                <p className="text-xs font-medium text-secondary-light uppercase tracking-wide mb-2">
                  Latency percentiles ({activePeriod})
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { label: "P50", value: percentiles.p50 },
                      { label: "P90", value: percentiles.p90 },
                      { label: "P99", value: percentiles.p99 },
                    ] as { label: string; value: number | null }[]
                  ).map(({ label, value }) => (
                    <div
                      key={label}
                      className="flex flex-col items-center py-2 px-1 rounded-lg bg-neutral-light"
                    >
                      <span className="text-[10px] font-semibold text-secondary-light uppercase tracking-widest">
                        {label}
                      </span>
                      <span className="text-sm font-semibold text-secondary mt-0.5">
                        {value !== null ? `${value} ms` : "—"}
                      </span>
                    </div>
                  ))}
                </div>
                {percentiles.count > 0 && (
                  <p className="text-[10px] text-secondary-light mt-1.5 text-right">
                    based on {percentiles.count} checks
                  </p>
                )}
              </div>
            )}

            {reliability && reliability.incidents > 0 && (
              <div className="mt-4 pt-3 border-t border-neutral-medium">
                <p className="text-xs font-medium text-secondary-light uppercase tracking-wide mb-2">
                  Reliability ({activePeriod})
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      {
                        label: "MTTR",
                        hint: "Mean time to recovery",
                        value: reliability.mttr_minutes !== null
                          ? formatDuration(reliability.mttr_minutes)
                          : "—",
                      },
                      {
                        label: "MTBF",
                        hint: "Mean time between failures",
                        value: reliability.mtbf_hours !== null
                          ? formatDuration(reliability.mtbf_hours * 60)
                          : "—",
                      },
                    ]
                  ).map(({ label, hint, value }) => (
                    <div
                      key={label}
                      className="flex flex-col items-center py-2 px-1 rounded-lg bg-neutral-light"
                      title={hint}
                    >
                      <span className="text-[10px] font-semibold text-secondary-light uppercase tracking-widest">
                        {label}
                      </span>
                      <span className="text-sm font-semibold text-secondary mt-0.5">
                        {value}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="text-[10px] text-secondary-light mt-1.5 text-right">
                  {reliability.incidents} incident{reliability.incidents !== 1 ? "s" : ""}
                </p>
              </div>
            )}
          </div>
        )}

        <div className="bg-surface border border-neutral-medium rounded-xl p-4">
          <p className="text-md text-secondary mb-2">Details</p>

          {isPaused ? (
            <p className="text-warning">Monitoring paused</p>
          ) : (
            <div className="text-sm text-secondary-light space-y-1">
              <p>
                <span className="text-secondary">Status:</span>{" "}
                <span className={statusColorMap[service.status]}>
                  {service.status.charAt(0) + service.status.slice(1).toLowerCase()}
                </span>
              </p>
              {service.sla_target != null && periodUptime !== null && (
                <p className="flex items-center gap-2">
                  <span className="text-secondary">SLA {service.sla_target}%:</span>
                  {periodUptime >= service.sla_target ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-success/15 text-success">
                      ✓ Within SLA
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-error/15 text-error">
                      ✗ Outside SLA
                    </span>
                  )}
                  <span className="text-secondary-light text-xs">({periodUptime}% {activePeriod})</span>
                </p>
              )}
              {service.monitor_type !== "ICMP" && service.monitor_type !== "DNS" && (
                <p>
                  <span className="text-secondary">Method:</span>{" "}
                  {service.method || "GET"}
                </p>
              )}
              <p>
                <span className="text-secondary">
                  {service.monitor_type === "ICMP" ? "Avg ping (3 pkts):" : "Latency:"}
                </span>{" "}
                {latency}
              </p>
              <p>
                <span className="text-secondary">Last check:</span> {lastCheck}
              </p>
              {service.url.startsWith("https://") && service.ssl_alert_threshold !== undefined && (
                <p>
                  <span className="text-secondary">SSL alert at:</span>{" "}
                  <span className="text-secondary-light">{service.ssl_alert_threshold} days before expiry</span>
                </p>
              )}
              {service.url.startsWith("https://") && (
                <p>
                  <span className="text-secondary">SSL expires:</span>{" "}
                  {sslDaysLeft !== null ? (
                    <span
                      className={
                        sslDaysLeft <= 7
                          ? "text-red-500 font-medium"
                          : sslDaysLeft <= 30
                          ? "text-yellow-500 font-medium"
                          : "text-green-600"
                      }
                    >
                      {sslDaysLeft > 0 ? `in ${sslDaysLeft} days` : "expired"}
                    </span>
                  ) : (
                    "checking..."
                  )}
                </p>
              )}
              {domainDaysLeft !== null && (
                <p>
                  <span className="text-secondary">Domain expires:</span>{" "}
                  <span
                    className={
                      domainDaysLeft <= 7
                        ? "text-red-500 font-medium"
                        : domainDaysLeft <= 30
                        ? "text-yellow-500 font-medium"
                        : "text-green-600"
                    }
                  >
                    {domainDaysLeft > 0 ? `in ${domainDaysLeft} days` : "expired"}
                  </span>
                </p>
              )}
              {service.monitor_type === "DNS" && (
                <>
                  <p>
                    <span className="text-secondary">Record type:</span>{" "}
                    {service.dns_record_type || "A"}
                  </p>
                  <p>
                    <span className="text-secondary">Expected IP:</span>{" "}
                    {service.dns_expected_ip
                      ? <span className="font-mono text-xs">{service.dns_expected_ip}</span>
                      : <span className="opacity-60">any (resolve only)</span>}
                  </p>
                </>
              )}
              {service.monitor_type === "HEARTBEAT" && service.heartbeat_token && (
                <HeartbeatSection token={service.heartbeat_token} lastPing={service.last_ping ?? null} />
              )}
            </div>
          )}
        </div>
      </div>

      {/* EMBED BADGE */}
      <div className="bg-surface border border-neutral-medium rounded-xl p-4">
        <p className="text-md text-secondary mb-3">Embed Status Badge</p>
        <div className="flex items-center gap-3 mb-4">
          <img
            src={`${badgeUrl}?_=${service.status}`}
            alt="status badge"
            className="h-5 flex-shrink-0"
          />
          <span className="text-xs text-secondary-light">
            Auto-updates on every check · no authentication required
          </span>
        </div>

        <div className="space-y-2">
          {[
            { key: "url",      label: "URL",      value: badgeUrl },
            { key: "markdown", label: "Markdown", value: `[![Status](${badgeUrl})](${service.url})` },
            { key: "html",     label: "HTML",     value: `<img src="${badgeUrl}" alt="${service.name} status">` },
          ].map(({ key, label, value }) => (
            <div key={key} className="flex items-center gap-2">
              <span className="text-xs text-secondary-light w-16 flex-shrink-0">{label}</span>
              <code className="flex-1 min-w-0 truncate text-xs bg-neutral-light text-secondary font-mono px-2 py-1.5 rounded-md">
                {value}
              </code>
              <button
                onClick={() => copyBadge(key, value)}
                className={`flex-shrink-0 px-2.5 py-1 text-xs rounded-md border transition-colors ${
                  badgeCopied === key
                    ? "bg-success/10 border-success/30 text-success"
                    : "bg-neutral-light border-neutral-medium text-secondary-light hover:text-secondary hover:bg-neutral-medium"
                }`}
              >
                {badgeCopied === key ? "Copied!" : "Copy"}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* MAINTENANCE WINDOWS */}
      <div className="bg-surface border border-neutral-medium rounded-xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="text-sm font-semibold text-secondary">Maintenance Windows</p>
            <p className="text-xs text-secondary-light mt-0.5">
              Schedule downtime to suppress alerts
            </p>
          </div>
          <button
            onClick={() => setShowMaintForm((p) => !p)}
            className="px-3 py-1.5 text-xs rounded-md bg-primary text-white hover:bg-primary-dark transition-colors"
          >
            {showMaintForm ? "Cancel" : "+ Schedule"}
          </button>
        </div>

        {showMaintForm && (
          <div className="mb-4 p-4 rounded-lg bg-neutral-light space-y-3">
            <input
              value={maintForm.title}
              onChange={(e) => setMaintForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="Title (e.g. Database upgrade)"
              className="w-full p-2 text-sm rounded-md bg-surface text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
            />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-secondary-light mb-1 block">Start</label>
                <input
                  type="datetime-local"
                  value={maintForm.start_at}
                  onChange={(e) => setMaintForm((p) => ({ ...p, start_at: e.target.value }))}
                  className="w-full p-2 text-sm rounded-md bg-surface text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
                />
              </div>
              <div>
                <label className="text-xs text-secondary-light mb-1 block">End</label>
                <input
                  type="datetime-local"
                  value={maintForm.end_at}
                  onChange={(e) => setMaintForm((p) => ({ ...p, end_at: e.target.value }))}
                  className="w-full p-2 text-sm rounded-md bg-surface text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
                />
              </div>
            </div>
            <input
              value={maintForm.reason}
              onChange={(e) => setMaintForm((p) => ({ ...p, reason: e.target.value }))}
              placeholder="Description (optional)"
              className="w-full p-2 text-sm rounded-md bg-surface text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
            />
            <div>
              <label className="text-xs text-secondary-light mb-1 block">Recurrence</label>
              <select
                value={maintForm.recurrence_rule}
                onChange={(e) => setMaintForm((p) => ({ ...p, recurrence_rule: e.target.value }))}
                className="w-full p-2 text-sm rounded-md bg-surface text-secondary focus:outline-none focus:ring-1 focus:ring-primary/40"
              >
                <option value="">None (one-time)</option>
                <option value="FREQ=DAILY">Daily</option>
                <option value="FREQ=WEEKLY">Weekly (same day)</option>
                <option value="FREQ=MONTHLY">Monthly (same date)</option>
                <option value="FREQ=YEARLY">Yearly (same date)</option>
              </select>
            </div>
            <div className="flex justify-end">
              <button
                onClick={handleCreateMaintenance}
                disabled={maintSaving || !maintForm.start_at || !maintForm.end_at}
                className="px-4 py-2 text-sm rounded-md bg-primary text-white hover:bg-primary-dark disabled:opacity-50 transition-colors"
              >
                {maintSaving ? "Saving..." : "Create window"}
              </button>
            </div>
          </div>
        )}

        {maintenance.length === 0 ? (
          <p className="text-sm text-secondary-light">No maintenance windows scheduled</p>
        ) : (
          <div className="space-y-2">
            {maintenance.map((w) => (
              <div
                key={w.id}
                className="flex items-start justify-between p-3 rounded-lg bg-neutral-light"
              >
                <div className="text-sm space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-secondary font-medium">
                      {w.title || "Scheduled Maintenance"}
                    </span>
                    {w.active && (
                      <span className="px-1.5 py-0.5 rounded text-xs bg-blue-500/15 text-blue-500 font-medium">
                        ACTIVE
                      </span>
                    )}
                    {w.recurrence_rule && (
                      <span className="px-1.5 py-0.5 rounded text-xs bg-purple-500/15 text-purple-500 font-medium">
                        recurring
                      </span>
                    )}
                  </div>
                  <p className="text-secondary-light text-xs">
                    {formatDate(w.start_at)} → {formatDate(w.end_at)}
                  </p>
                  {w.reason && (
                    <p className="text-secondary-light text-xs">{w.reason}</p>
                  )}
                </div>
                <button
                  onClick={() => handleDeleteMaintenance(w.id)}
                  className="ml-4 text-xs text-error hover:text-red-700 transition-colors flex-shrink-0"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* CHECK CONFIGURATION */}
      {config && (
        <div className="bg-surface border border-neutral-medium rounded-xl p-6">
          <div className="flex items-start justify-between mb-5">
            <div>
              <p className="text-sm font-semibold text-secondary">Check configuration</p>
              <p className="text-xs text-secondary-light mt-0.5">
                Override global monitoring settings for this service
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-secondary-light">
                {configOverride ? "Custom" : "Global defaults"}
              </span>
              <button
                role="switch"
                aria-checked={configOverride}
                onClick={() => handleToggleOverride(!configOverride)}
                className={`relative w-11 h-6 rounded-full transition-colors ${
                  configOverride ? "bg-primary" : "bg-neutral-medium"
                }`}
              >
                <span
                  className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full shadow transition-transform ${
                    configOverride ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>
          </div>

          {/* HTTP METHOD */}
          <div className="mb-5">
            <p className="text-xs font-medium text-secondary-light mb-3 uppercase tracking-wide">
              HTTP options
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-medium text-secondary mb-1 block">Method</label>
                <select
                  value={configForm.method}
                  onChange={(e) => setConfigForm((p) => ({ ...p, method: e.target.value }))}
                  className="w-full p-2 text-sm rounded-md bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
                >
                  {["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"].map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-secondary mb-1 block">
                  Expected status codes
                </label>
                <input
                  value={configForm.expected_codes_str}
                  onChange={(e) => setConfigForm((p) => ({ ...p, expected_codes_str: e.target.value }))}
                  placeholder="200, 201 (empty = 2xx)"
                  className="w-full p-2 text-sm rounded-md bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
                />
              </div>
            </div>

            <div className="mt-4">
              <label className="text-xs font-medium text-secondary mb-1 block">
                Keyword check
              </label>
              <input
                value={configForm.keyword}
                onChange={(e) => setConfigForm((p) => ({ ...p, keyword: e.target.value }))}
                placeholder='Response must contain this text (e.g. "status":"ok")'
                className="w-full p-2 text-sm rounded-md bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
              />
            </div>

            <div className="mt-4">
              <label className="text-xs font-medium text-secondary mb-1 block">
                Request headers (JSON)
              </label>
              <textarea
                value={configForm.headers_str}
                onChange={(e) => setConfigForm((p) => ({ ...p, headers_str: e.target.value }))}
                placeholder={'{\n  "Authorization": "Bearer token"\n}'}
                rows={3}
                className="w-full p-2 text-sm rounded-md bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40 font-mono resize-none"
              />
            </div>

            <div className="mt-4">
              <label className="text-xs font-medium text-secondary mb-1 block">
                Request body
              </label>
              <textarea
                value={configForm.request_body}
                onChange={(e) => setConfigForm((p) => ({ ...p, request_body: e.target.value }))}
                placeholder='{"key": "value"}'
                rows={3}
                className="w-full p-2 text-sm rounded-md bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40 font-mono resize-none"
              />
            </div>
          </div>

          {/* TIMING OVERRIDES */}
          <fieldset disabled={!configOverride} className="space-y-4">
            <p className="text-xs font-medium text-secondary-light uppercase tracking-wide">
              Timing overrides
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <ConfigField
                label="Check interval"
                unit="s"
                hint={`Global: ${config.effective.check_interval}s`}
                value={configForm.check_interval ?? config.effective.check_interval}
                disabled={!configOverride}
                min={5}
                max={300}
                onChange={(v) => setTimingField("check_interval", v)}
              />
              <ConfigField
                label="Timeout"
                unit="s"
                hint={`Global: ${config.effective.timeout}s`}
                value={configForm.timeout ?? config.effective.timeout}
                disabled={!configOverride}
                min={1}
                max={30}
                onChange={(v) => setTimingField("timeout", v)}
              />
              <ConfigField
                label="Max retries"
                unit="attempts"
                hint={`Global: ${config.effective.max_retries}`}
                value={configForm.max_retries ?? config.effective.max_retries}
                disabled={!configOverride}
                min={1}
                max={10}
                onChange={(v) => setTimingField("max_retries", v)}
              />
            </div>

            <div>
              <p className="text-xs font-medium text-secondary-light mb-3 uppercase tracking-wide">
                Latency thresholds
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <ConfigField
                  label="UP threshold"
                  unit="ms"
                  hint={`Global: ${config.effective.up_latency}ms`}
                  value={configForm.up_latency ?? config.effective.up_latency}
                  disabled={!configOverride}
                  min={50}
                  max={(configForm.degraded_latency ?? config.effective.degraded_latency) - 1}
                  onChange={(v) => setTimingField("up_latency", v)}
                />
                <ConfigField
                  label="DEGRADED threshold"
                  unit="ms"
                  hint={`Global: ${config.effective.degraded_latency}ms`}
                  value={configForm.degraded_latency ?? config.effective.degraded_latency}
                  disabled={!configOverride}
                  min={(configForm.up_latency ?? config.effective.up_latency) + 1}
                  max={5000}
                  onChange={(v) => setTimingField("degraded_latency", v)}
                />
              </div>

              {configOverride && (
                <div className="mt-3 flex items-center gap-2 text-xs flex-wrap">
                  <span className="px-2 py-1 rounded bg-success/15 text-success font-medium">
                    UP &lt; {configForm.up_latency ?? config.effective.up_latency}ms
                  </span>
                  <span className="text-secondary-light">→</span>
                  <span className="px-2 py-1 rounded bg-warning/15 text-warning font-medium">
                    DEGRADED {configForm.up_latency ?? config.effective.up_latency}–
                    {configForm.degraded_latency ?? config.effective.degraded_latency}ms
                  </span>
                  <span className="text-secondary-light">→</span>
                  <span className="px-2 py-1 rounded bg-error/15 text-error font-medium">
                    DOWN &gt; {configForm.degraded_latency ?? config.effective.degraded_latency}ms
                  </span>
                </div>
              )}
            </div>
          </fieldset>

          <div className="mt-6 flex justify-end border-t border-neutral-medium pt-4">
            <button
              onClick={handleSaveConfig}
              disabled={configSave === "saving"}
              className={`px-4 py-2 text-sm rounded-md transition-colors ${
                configSave === "saved"
                  ? "bg-green-600 text-white"
                  : configSave === "error"
                  ? "bg-red-600 text-white"
                  : configSave === "saving"
                  ? "bg-primary/60 text-white cursor-not-allowed"
                  : "bg-primary text-white hover:bg-primary-dark"
              }`}
            >
              {configSave === "saving"
                ? "Saving..."
                : configSave === "saved"
                ? "Saved!"
                : configSave === "error"
                ? "Error — try again"
                : "Save configuration"}
            </button>
          </div>
        </div>
      )}

      {/* RECENT EVENTS */}
      <div className="bg-surface border border-neutral-medium rounded-xl p-4">
        <p className="text-md text-secondary mb-2">Recent events</p>

        {events.length === 0 ? (
          <p className="text-sm text-secondary-light">No events yet</p>
        ) : (
          events
            .slice()
            .reverse()
            .map((event, index) => {
              const mapped = mapEvent(event);
              if (!mapped) return null;

              return (
                <div key={event.id}>
                  <div className="text-sm text-secondary-light space-y-1">
                    <div className="flex items-center gap-2">
                      {mapped.icon}
                      <h4 className="text-secondary">{mapped.label}</h4>
                    </div>
                    <p>{formatDate(event.created_at)}</p>
                  </div>
                  {index < events.length - 1 && (
                    <hr className="border-neutral-medium mt-2 mb-2" />
                  )}
                </div>
              );
            })
        )}
      </div>

      {/* INCIDENTS */}
      <div className="bg-surface border border-neutral-medium rounded-xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="text-sm font-semibold text-secondary">Incidents</p>
            <p className="text-xs text-secondary-light mt-0.5">Track and communicate ongoing issues</p>
          </div>
          <button
            onClick={() => setShowIncidentForm((p) => !p)}
            className="px-3 py-1.5 text-xs rounded-md bg-primary text-white hover:bg-primary-dark transition-colors"
          >
            {showIncidentForm ? "Cancel" : "+ New incident"}
          </button>
        </div>

        {showIncidentForm && (
          <div className="mb-4 p-4 rounded-lg bg-neutral-light space-y-3">
            <input
              value={incidentTitle}
              onChange={(e) => setIncidentTitle(e.target.value)}
              placeholder="Incident title (e.g. API response errors)"
              className="w-full p-2 text-sm rounded-md bg-surface text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
            />
            <div className="flex justify-end">
              <button
                onClick={handleCreateIncident}
                disabled={incidentSaving || !incidentTitle.trim()}
                className="px-4 py-2 text-sm rounded-md bg-primary text-white hover:bg-primary-dark disabled:opacity-50 transition-colors"
              >
                {incidentSaving ? "Creating..." : "Create incident"}
              </button>
            </div>
          </div>
        )}

        {incidents.length === 0 ? (
          <p className="text-sm text-secondary-light">No incidents reported</p>
        ) : (
          <div className="space-y-3">
            {incidents.map((inc) => {
              const statusColors: Record<string, string> = {
                INVESTIGATING: "bg-error/10 text-error",
                IDENTIFIED: "bg-warning/10 text-warning",
                MONITORING: "bg-blue-500/10 text-blue-500",
                RESOLVED: "bg-success/10 text-success",
              };
              const isExpanded = expandedIncident === inc.id;
              return (
                <div key={inc.id} className="rounded-lg border border-neutral-medium overflow-hidden">
                  <div
                    className="flex items-center justify-between px-4 py-3 cursor-pointer hover:bg-neutral-light transition-colors"
                    onClick={() => setExpandedIncident(isExpanded ? null : inc.id)}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`px-2 py-0.5 rounded text-xs font-medium flex-shrink-0 ${statusColors[inc.status] ?? ""}`}>
                        {inc.status}
                      </span>
                      <span className="text-sm text-secondary truncate">{inc.title}</span>
                    </div>
                    <div className="flex items-center gap-2 ml-2 flex-shrink-0">
                      <span className="text-xs text-secondary-light">{formatDate(inc.created_at)}</span>
                      <span className="text-secondary-light text-xs">{isExpanded ? "▲" : "▼"}</span>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="px-4 pb-4 border-t border-neutral-medium space-y-3 pt-3">
                      {inc.updates.length > 0 && (
                        <div className="space-y-2">
                          {inc.updates.map((u, i) => (
                            <div key={i} className="text-xs text-secondary-light border-l-2 border-neutral-medium pl-3">
                              <span className="text-secondary font-medium">{u.message || "—"}</span>
                              <span className="ml-2">{formatDate(u.timestamp ?? u.created_at)}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {inc.status !== "RESOLVED" && (
                        <div className="space-y-2">
                          <input
                            value={updateMsg[inc.id] || ""}
                            onChange={(e) => setUpdateMsg((prev) => ({ ...prev, [inc.id]: e.target.value }))}
                            placeholder="Update message (optional)"
                            className="w-full p-2 text-sm rounded-md bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
                          />
                          <div className="flex gap-2 flex-wrap">
                            {(["IDENTIFIED", "MONITORING", "RESOLVED"] as Incident["status"][])
                              .filter((s) => s !== inc.status)
                              .map((s) => (
                                <button
                                  key={s}
                                  onClick={() => handleIncidentUpdate(inc.id, s)}
                                  className="px-3 py-1.5 text-xs rounded-md bg-neutral-light border border-neutral-medium text-secondary hover:bg-neutral-medium transition-colors"
                                >
                                  → {s}
                                </button>
                              ))}
                          </div>
                        </div>
                      )}

                      <div className="flex justify-end">
                        <button
                          onClick={() => handleDeleteIncident(inc.id)}
                          className="text-xs text-error hover:text-red-700 transition-colors"
                        >
                          Delete incident
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* DELETE CONFIRMATION */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setShowDeleteConfirm(false)}
          />
          <div className="relative w-full max-w-sm bg-surface border border-neutral-medium rounded-xl shadow-xl p-6 space-y-4">
            <h3 className="text-base font-semibold text-secondary">Delete service?</h3>
            <p className="text-sm text-secondary-light">
              <span className="font-medium text-secondary">{service.name}</span> and all its
              check history and events will be permanently removed. This cannot be undone.
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="px-4 py-2 text-sm rounded-md bg-neutral-light text-secondary hover:bg-neutral-medium transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="px-4 py-2 text-sm rounded-md bg-red-600 text-white hover:bg-red-700 disabled:opacity-50 transition-colors"
              >
                {deleting ? "Deleting..." : "Yes, delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Heartbeat URL panel ────────────────────────────────────────────────────────

function HeartbeatSection({ token, lastPing }: { token: string; lastPing: string | null }) {
  const [copied, setCopied] = useState(false);
  const url = `${window.location.origin}/api/v1/public/heartbeat/${token}`;

  function copy() {
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  return (
    <div className="mt-3 p-3 rounded-lg bg-neutral-light border border-neutral-medium space-y-2">
      <p className="text-xs font-semibold text-secondary">Heartbeat URL</p>
      <p className="text-xs text-secondary-light">
        POST this URL from your cron job or script to signal it ran successfully.
        If no ping arrives within the configured check interval the service goes DOWN.
      </p>
      <div className="flex items-center gap-2">
        <code className="flex-1 text-xs font-mono bg-surface px-2 py-1.5 rounded border border-neutral-medium text-secondary break-all">
          {url}
        </code>
        <button
          onClick={copy}
          className="flex-shrink-0 px-3 py-1.5 text-xs rounded-md bg-primary text-white hover:bg-primary-dark transition-colors"
        >
          {copied ? "Copied!" : "Copy"}
        </button>
      </div>
      {lastPing && (
        <p className="text-xs text-secondary-light">
          Last ping: {new Date(lastPing).toLocaleString()}
        </p>
      )}
      {!lastPing && (
        <p className="text-xs text-warning">No ping received yet.</p>
      )}
    </div>
  );
}
