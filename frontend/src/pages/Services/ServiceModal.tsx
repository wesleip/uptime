import { useEffect, useState } from "react";
import api from "../../services/api";

type MonitorType = "HTTP" | "TCP" | "ICMP" | "WEBSOCKET" | "DNS" | "HEARTBEAT";
type PriorityLevel = "critical" | "high" | "medium" | "low";

interface ServiceGroup {
  id: number;
  name: string;
  color: string;
}

interface Service {
  id?: number;
  name: string;
  url: string;
  status?: string;
  tags?: string[];
  group_id?: number | null;
  depends_on?: number | null;
  monitor_type?: MonitorType;
  tcp_port?: number | null;
  dns_record_type?: string;
  dns_expected_ip?: string | null;
  ssl_alert_threshold?: number;
  slack_webhook_url?: string | null;
  discord_webhook_url?: string | null;
  teams_webhook_url?: string | null;
  notes?: string | null;
  sla_target?: number | null;
  priority?: string | null;
  min_locations_down?: number;
}

interface ServiceOption {
  id: number;
  name: string;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSave: (service: Service, isEdit: boolean) => void;
  service?: Service | null;
}

const MONITOR_TYPES: { value: MonitorType; label: string; hint: string }[] = [
  { value: "HTTP",      label: "HTTP / HTTPS", hint: "Web endpoint or REST API" },
  { value: "TCP",       label: "TCP Port",     hint: "Open port check (DB, SMTP, etc.)" },
  { value: "ICMP",      label: "ICMP Ping",    hint: "Ping (avg of 3 packets)" },
  { value: "WEBSOCKET", label: "WebSocket",    hint: "WS / WSS endpoint" },
  { value: "DNS",       label: "DNS",          hint: "Resolve hostname to expected IP" },
  { value: "HEARTBEAT", label: "Heartbeat",    hint: "Cron / job pings a unique URL" },
];

const DNS_RECORD_TYPES = ["A", "AAAA"];

function urlPlaceholder(type: MonitorType) {
  if (type === "TCP")  return "192.168.1.1 or hostname";
  if (type === "ICMP") return "192.168.1.1 or hostname";
  if (type === "WEBSOCKET") return "wss://socket.example.com";
  if (type === "DNS")  return "example.com";
  return "https://api.example.com";
}

function urlLabel(type: MonitorType) {
  if (type === "TCP" || type === "ICMP") return "Host / IP";
  if (type === "DNS") return "Hostname";
  return "URL";
}

function validateUrl(url: string, type: MonitorType): string | null {
  if (type === "HEARTBEAT") return null;
  const trimmed = url.trim();
  if (!trimmed) return "URL / host is required.";
  if (type === "HTTP" && !/^https?:\/\/.+/.test(trimmed))
    return "URL must start with http:// or https://";
  if (type === "WEBSOCKET" && !/^wss?:\/\/.+/.test(trimmed))
    return "URL must start with ws:// or wss://";
  return null;
}

export default function ServiceModal({ isOpen, onClose, onSave, service }: Props) {
  const isEdit = !!service;

  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [groupId, setGroupId] = useState<number | null>(null);
  const [groups, setGroups] = useState<ServiceGroup[]>([]);
  const [dependsOn, setDependsOn] = useState<number | null>(null);
  const [allServices, setAllServices] = useState<ServiceOption[]>([]);
  const [monitorType, setMonitorType] = useState<MonitorType>("HTTP");
  const [tcpPort, setTcpPort] = useState("");
  const [dnsRecordType, setDnsRecordType] = useState("A");
  const [dnsExpectedIp, setDnsExpectedIp] = useState("");
  const [sslAlertThreshold, setSslAlertThreshold] = useState("30");
  const [slackUrl, setSlackUrl] = useState("");
  const [discordUrl, setDiscordUrl] = useState("");
  const [teamsUrl, setTeamsUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [slaTarget, setSlaTarget] = useState("");
  const [priority, setPriority] = useState<PriorityLevel>("medium");
  const [minLocationsDown, setMinLocationsDown] = useState(1);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isOpen) {
      api.get("/api/v1/groups/").then((r) => setGroups(r.data)).catch(() => {});
      api.get("/api/v1/services/").then((r) => {
        const svcs: ServiceOption[] = (r.data.services as any[]).map((s: any) => ({ id: s.id, name: s.name }));
        setAllServices(svcs);
      }).catch(() => {});
    }
  }, [isOpen]);

  useEffect(() => {
    if (service) {
      setName(service.name);
      setUrl(service.url);
      setTagsInput((service.tags || []).join(", "));
      setGroupId(service.group_id ?? null);
      setDependsOn(service.depends_on ?? null);
      setMonitorType(service.monitor_type || "HTTP");
      setTcpPort(service.tcp_port ? String(service.tcp_port) : "");
      setDnsRecordType(service.dns_record_type || "A");
      setDnsExpectedIp(service.dns_expected_ip || "");
      setSslAlertThreshold(String(service.ssl_alert_threshold ?? 30));
      setSlackUrl(service.slack_webhook_url || "");
      setDiscordUrl(service.discord_webhook_url || "");
      setTeamsUrl(service.teams_webhook_url || "");
      setNotes(service.notes || "");
      setSlaTarget(service.sla_target != null ? String(service.sla_target) : "");
      setPriority((service.priority as PriorityLevel) || "medium");
      setMinLocationsDown(service.min_locations_down ?? 1);
    } else {
      setName(""); setUrl(""); setTagsInput("");
      setGroupId(null);
      setDependsOn(null);
      setMonitorType("HTTP"); setTcpPort("");
      setDnsRecordType("A"); setDnsExpectedIp("");
      setSslAlertThreshold("30");
      setSlackUrl(""); setDiscordUrl(""); setTeamsUrl("");
      setNotes(""); setSlaTarget("");
      setPriority("medium");
      setMinLocationsDown(1);
    }
    setError("");
  }, [service, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  function handleSubmit() {
    if (!name.trim()) { setError("Service name is required."); return; }
    const urlErr = validateUrl(url, monitorType);
    if (urlErr) { setError(urlErr); return; }
    if (monitorType === "TCP" && !tcpPort) { setError("TCP port is required."); return; }

    const tags = tagsInput.split(",").map((t) => t.trim()).filter(Boolean);
    const payload: Service = {
      name: name.trim(), url: url.trim(), tags,
      group_id: groupId,
      depends_on: dependsOn,
      monitor_type: monitorType,
      tcp_port: tcpPort ? Number(tcpPort) : null,
      dns_record_type: dnsRecordType,
      dns_expected_ip: dnsExpectedIp.trim() || null,
      ssl_alert_threshold: Number(sslAlertThreshold) || 30,
      slack_webhook_url: slackUrl.trim() || null,
      discord_webhook_url: discordUrl.trim() || null,
      teams_webhook_url: teamsUrl.trim() || null,
      notes: notes.trim() || null,
      sla_target: slaTarget !== "" ? Math.min(100, Math.max(0, parseFloat(slaTarget))) : null,
      priority,
      min_locations_down: Math.max(1, minLocationsDown),
    };
    onSave(isEdit && service?.id ? { ...payload, id: service.id } : payload, isEdit);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />

      <div className="relative w-full max-w-md bg-surface border border-neutral-medium rounded-xl shadow-xl p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-secondary">
            {isEdit ? "Edit Service" : "Create Service"}
          </h2>
          <button onClick={onClose} aria-label="Close"
            className="p-1.5 rounded-lg text-secondary-light hover:text-secondary hover:bg-neutral-light transition-colors">
            <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="space-y-3">
          {/* Monitor type */}
          <div>
            <label className="text-xs text-secondary-light mb-1 block">Monitor type</label>
            <div className="grid grid-cols-2 gap-1.5">
              {MONITOR_TYPES.map((mt) => (
                <button
                  key={mt.value}
                  type="button"
                  onClick={() => { setMonitorType(mt.value); setError(""); }}
                  className={`p-2 text-left rounded-lg border transition-colors ${
                    monitorType === mt.value
                      ? "border-primary bg-primary/5 text-primary"
                      : "border-neutral-medium text-secondary-light hover:border-neutral-medium hover:bg-neutral-light"
                  }`}
                >
                  <p className="text-xs font-medium">{mt.label}</p>
                  <p className="text-[10px] opacity-70 mt-0.5">{mt.hint}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Name */}
          <div>
            <label className="text-xs text-secondary-light mb-1 block">Service name</label>
            <input value={name} onChange={(e) => { setName(e.target.value); setError(""); }}
              placeholder="My API"
              className="w-full p-2 text-sm rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40" />
          </div>

          {/* URL / Host / Hostname — hidden for HEARTBEAT */}
          {monitorType !== "HEARTBEAT" && (
            <div>
              <label className="text-xs text-secondary-light mb-1 block">{urlLabel(monitorType)}</label>
              <input value={url} onChange={(e) => { setUrl(e.target.value); setError(""); }}
                placeholder={urlPlaceholder(monitorType)}
                className="w-full p-2 text-sm rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40" />
            </div>
          )}
          {monitorType === "HEARTBEAT" && (
            <p className="text-xs text-secondary-light bg-neutral-light rounded-lg p-3">
              A unique ping URL will be generated after saving. Configure your cron job or script
              to POST to that URL at each successful run.
            </p>
          )}

          {/* TCP port */}
          {monitorType === "TCP" && (
            <div>
              <label className="text-xs text-secondary-light mb-1 block">Port</label>
              <input type="number" min={1} max={65535} value={tcpPort}
                onChange={(e) => { setTcpPort(e.target.value); setError(""); }}
                placeholder="5432"
                className="w-full p-2 text-sm rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40" />
            </div>
          )}

          {/* DNS fields */}
          {monitorType === "DNS" && (
            <>
              <div>
                <label className="text-xs text-secondary-light mb-1 block">Record type</label>
                <div className="flex gap-1.5">
                  {DNS_RECORD_TYPES.map((rt) => (
                    <button
                      key={rt} type="button"
                      onClick={() => setDnsRecordType(rt)}
                      className={`px-3 py-1.5 text-xs rounded-lg border font-medium transition-colors
                        ${dnsRecordType === rt
                          ? "border-primary bg-primary/5 text-primary"
                          : "border-neutral-medium text-secondary-light hover:bg-neutral-light"}`}
                    >
                      {rt}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-xs text-secondary-light mb-1 block">
                  Expected IP <span className="opacity-60">(optional — leave blank to only verify resolution)</span>
                </label>
                <input value={dnsExpectedIp}
                  onChange={(e) => setDnsExpectedIp(e.target.value)}
                  placeholder={dnsRecordType === "AAAA" ? "2606:4700:4700::1111" : "1.1.1.1"}
                  className="w-full p-2 text-sm rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40" />
              </div>
            </>
          )}

          {/* SSL alert threshold — only for HTTP/HTTPS */}
          {(monitorType === "HTTP" || monitorType === "WEBSOCKET") && (
            <div>
              <label className="text-xs text-secondary-light mb-1 block">
                SSL alert threshold <span className="opacity-60">(days before expiry)</span>
              </label>
              <input
                type="number" min={1} max={365}
                value={sslAlertThreshold}
                onChange={(e) => setSslAlertThreshold(e.target.value)}
                className="w-full p-2 text-sm rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
              />
            </div>
          )}

          {/* Group */}
          {groups.length > 0 && (
            <div>
              <label className="text-xs text-secondary-light mb-1 block">Group</label>
              <select
                value={groupId ?? ""}
                onChange={(e) => setGroupId(e.target.value ? Number(e.target.value) : null)}
                className="w-full p-2 text-sm rounded-lg bg-neutral-light text-secondary focus:outline-none focus:ring-1 focus:ring-primary/40"
              >
                <option value="">— No group —</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
            </div>
          )}

          {/* Depends on */}
          {allServices.filter((s) => s.id !== service?.id).length > 0 && (
            <div>
              <label className="text-xs text-secondary-light mb-1 block">Depends on</label>
              <select
                value={dependsOn ?? ""}
                onChange={(e) => setDependsOn(e.target.value ? Number(e.target.value) : null)}
                className="w-full p-2 text-sm rounded-lg bg-neutral-light text-secondary focus:outline-none focus:ring-1 focus:ring-primary/40"
              >
                <option value="">— None —</option>
                {allServices.filter((s) => s.id !== service?.id).map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
          )}

          {/* Tags */}
          <div>
            <label className="text-xs text-secondary-light mb-1 block">Tags (comma-separated)</label>
            <input value={tagsInput} onChange={(e) => setTagsInput(e.target.value)}
              placeholder="api, production, payment"
              className="w-full p-2 text-sm rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40" />
          </div>

          {/* Priority */}
          <div>
            <label className="text-xs text-secondary-light mb-1 block">Priority</label>
            <div className="grid grid-cols-4 gap-1.5">
              {(["critical", "high", "medium", "low"] as PriorityLevel[]).map((p) => {
                const colors: Record<PriorityLevel, string> = {
                  critical: "border-error/60 bg-error/5 text-error",
                  high:     "border-warning/60 bg-warning/5 text-warning",
                  medium:   "border-primary/60 bg-primary/5 text-primary",
                  low:      "border-neutral-medium bg-neutral-light text-secondary-light",
                };
                const idle = "border-neutral-medium text-secondary-light hover:bg-neutral-light";
                return (
                  <button
                    key={p} type="button"
                    onClick={() => setPriority(p)}
                    className={`py-1.5 text-xs rounded-lg border font-medium capitalize transition-colors
                      ${priority === p ? colors[p] : idle}`}
                  >
                    {p}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="text-xs text-secondary-light mb-1 block">Notes <span className="opacity-60">(optional context)</span></label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              placeholder="Responsible team, dependencies, runbook link…"
              className="w-full p-2 text-sm rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40 resize-none"
            />
          </div>

          {/* SLA target */}
          <div>
            <label className="text-xs text-secondary-light mb-1 block">
              SLA target % <span className="opacity-60">(optional — e.g. 99.9)</span>
            </label>
            <input
              type="number"
              min={0} max={100} step={0.01}
              value={slaTarget}
              onChange={(e) => setSlaTarget(e.target.value)}
              placeholder="99.9"
              className="w-full p-2 text-sm rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
            />
          </div>

          {/* Multi-location */}
          <div>
            <label className="text-xs text-secondary-light mb-1 block">
              Min locations DOWN to alert{" "}
              <span className="opacity-60">(1 = any single location triggers alert)</span>
            </label>
            <input
              type="number"
              min={1}
              value={minLocationsDown}
              onChange={(e) => setMinLocationsDown(Math.max(1, parseInt(e.target.value) || 1))}
              className="w-full p-2 text-sm rounded-lg bg-neutral-light text-secondary focus:outline-none focus:ring-1 focus:ring-primary/40"
            />
          </div>

          {/* Notifications override */}
          <div className="pt-1 border-t border-neutral-medium">
            <p className="text-xs font-medium text-secondary-light mb-2 uppercase tracking-wide">
              Notifications (overrides global)
            </p>
            <div className="space-y-2">
              <div>
                <label className="text-xs text-secondary-light mb-1 block">Slack webhook URL</label>
                <input value={slackUrl} onChange={(e) => setSlackUrl(e.target.value)}
                  placeholder="https://hooks.slack.com/..."
                  className="w-full p-2 text-sm rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40" />
              </div>
              <div>
                <label className="text-xs text-secondary-light mb-1 block">Discord webhook URL</label>
                <input value={discordUrl} onChange={(e) => setDiscordUrl(e.target.value)}
                  placeholder="https://discord.com/api/webhooks/..."
                  className="w-full p-2 text-sm rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40" />
              </div>
              <div>
                <label className="text-xs text-secondary-light mb-1 block">Microsoft Teams webhook URL</label>
                <input value={teamsUrl} onChange={(e) => setTeamsUrl(e.target.value)}
                  placeholder="https://outlook.office.com/webhook/..."
                  className="w-full p-2 text-sm rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40" />
              </div>
            </div>
          </div>
        </div>

        {error && <p className="mt-3 text-xs text-error">{error}</p>}

        <div className="flex justify-end gap-2 mt-6">
          <button onClick={onClose}
            className="px-4 py-2 text-sm rounded-lg bg-neutral-light text-secondary hover:bg-neutral-medium transition-colors">
            Cancel
          </button>
          <button onClick={handleSubmit}
            className="px-4 py-2 text-sm rounded-lg bg-primary text-white hover:bg-primary-dark transition-colors">
            {isEdit ? "Save" : "Create"}
          </button>
        </div>
      </div>
    </div>
  );
}
