import { useEffect, useMemo, useRef, useState } from "react";
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer,
  CartesianGrid, PieChart, Pie, Cell, Legend,
} from "recharts";
import { IconDownload } from "@tabler/icons-react";
import api from "../../services/api";
import { useTheme } from "../../contexts/ThemeContext";

interface Kpis {
  uptime: number;
  down: number;
  degraded: number;
  paused: number;
  avg_latency: number;
}
interface LatencyPoint { time: string; latency: number; }
interface Incident { time: string; service_name: string; type: string; service_id: number; }
interface ServiceRow { id: number; name: string; url: string; status: string; latency: number | null; uptime: number; sla_target?: number | null; sla_met?: boolean | null; }
interface DistributionEntry { name: string; value: number; }
interface AnalyticsData {
  kpis: Kpis;
  latency_over_time: LatencyPoint[];
  incidents: Incident[];
  services: ServiceRow[];
  health_distribution: DistributionEntry[];
}

const COLORS = ["#22c55e", "#f59e0b", "#ef4444", "#64748b"];

const PERIODS = [
  { label: "24h", days: 1 },
  { label: "7d",  days: 7 },
  { label: "30d", days: 30 },
  { label: "90d", days: 90 },
] as const;

export default function Analytics() {
  const { dark } = useTheme();
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [period, setPeriod] = useState<number>(30);

  async function exportCsv() {
    const res = await api.get(`/api/v1/analytics/export?days=${period}`, { responseType: "blob" });
    const url = URL.createObjectURL(new Blob([res.data], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = res.headers["content-disposition"]?.match(/filename=(.+)/)?.[1] ?? `analytics_${period}d.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  useEffect(() => {
    const fetchData = async () => {
      try {
        const res = await api.get<AnalyticsData>(`/api/v1/analytics/?days=${period}`);
        setData(res.data);
      } catch { /* keep previous data */ }
    };
    fetchData();
    const interval = setInterval(fetchData, 5000);
    return () => clearInterval(interval);
  }, [period]);

  if (!data) {
    return (
      <div className="flex items-center justify-center h-48 text-secondary-light text-sm">
        Loading...
      </div>
    );
  }

  const { kpis, latency_over_time, incidents, services, health_distribution } = data;

  const tooltipStyle = {
    backgroundColor: dark ? "#1e293b" : "#ffffff",
    border: `1px solid ${dark ? "#334155" : "#e2e8f0"}`,
    borderRadius: "8px",
    color: dark ? "#e2e8f0" : "#0f172a",
    fontSize: "12px",
    boxShadow: "0 4px 12px rgb(0 0 0 / 0.1)",
  };
  const axisTickStyle = { fill: dark ? "#94a3b8" : "#64748b", fontSize: 11 };
  const gridStroke = dark ? "#334155" : "#e2e8f0";
  const legendStyle = { color: dark ? "#94a3b8" : "#64748b", fontSize: 12 };

  return (
    <div className="space-y-6">

      {/* PAGE HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-secondary">Analytics</h1>
          <p className="text-sm text-secondary-light mt-1">
            Health metrics and incident history across all services
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <div className="flex gap-1 bg-neutral-light rounded-lg p-1">
            {PERIODS.map(({ label, days }) => (
              <button
                key={label}
                onClick={() => setPeriod(days)}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                  period === days
                    ? "bg-surface text-secondary shadow-sm"
                    : "text-secondary-light hover:text-secondary"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            onClick={exportCsv}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-medium bg-surface text-secondary-light hover:text-secondary hover:bg-surface-hover text-xs font-medium transition-colors"
          >
            <IconDownload size={13} />
            Export CSV
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <KpiCard label="Uptime" value={`${kpis.uptime}%`} color="green" />
        <KpiCard label="Down" value={kpis.down} color="red" />
        <KpiCard label="Degraded" value={kpis.degraded} color="yellow" />
        <KpiCard label="Paused" value={kpis.paused} color="gray" />
        <KpiCard label="Avg Latency" value={`${kpis.avg_latency}ms`} color="blue" />
      </div>

      {/* LATENCY CHART */}
      <div className="bg-surface border border-neutral-medium rounded-xl p-5">
        <h2 className="text-sm font-semibold text-secondary mb-4">Latency over time</h2>
        <div className="h-72">
          {latency_over_time.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={latency_over_time}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="time" tick={axisTickStyle} />
                <YAxis tick={axisTickStyle} unit="ms" />
                <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${v}ms`, "Latency"]} />
                <Line type="monotone" dataKey="latency" stroke="#3b82f6" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState message="No check data yet" />
          )}
        </div>
      </div>

      {/* LOWER SECTION */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* INCIDENTS */}
        <div className="bg-surface border border-neutral-medium rounded-xl p-5 flex flex-col">
          <h2 className="text-sm font-semibold text-secondary mb-4 flex-shrink-0">Incident timeline</h2>
          {incidents.length > 0 ? (
            <div className="overflow-y-auto max-h-64 space-y-2 pr-1">
              {incidents.map((i, idx) => (
                <div key={idx} className="flex items-center justify-between py-2 border-b border-neutral-medium last:border-0">
                  <span className="text-xs text-secondary-light w-24 flex-shrink-0">{i.time}</span>
                  <span className="text-sm font-medium text-secondary truncate flex-1 mx-3">{i.service_name}</span>
                  <StatusBadge status={i.type} />
                </div>
              ))}
            </div>
          ) : (
            <EmptyState message="No incidents recorded" />
          )}
        </div>

        {/* HEALTH DISTRIBUTION */}
        <div className="bg-surface border border-neutral-medium rounded-xl p-5">
          <h2 className="text-sm font-semibold text-secondary mb-4">Health distribution</h2>
          <div className="h-64">
            {services.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={health_distribution} dataKey="value" nameKey="name" outerRadius={80} innerRadius={40}>
                    {health_distribution.map((_, index) => (
                      <Cell key={index} fill={COLORS[index]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend
                    iconType="circle"
                    iconSize={8}
                    formatter={(value) => (
                      <span style={legendStyle}>{value}</span>
                    )}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState message="No services registered" />
            )}
          </div>
        </div>
      </div>

      {/* ENDPOINT TABLE */}
      <div className="bg-surface border border-neutral-medium rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-medium">
          <h2 className="text-sm font-semibold text-secondary">Endpoint health</h2>
        </div>

        {services.length > 0 ? (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-medium">
                <th className="text-left px-5 py-3 text-xs font-medium text-secondary-light uppercase tracking-wide">Endpoint</th>
                <th className="text-left px-5 py-3 text-xs font-medium text-secondary-light uppercase tracking-wide">Status</th>
                <th className="text-left px-5 py-3 text-xs font-medium text-secondary-light uppercase tracking-wide">Latency</th>
                <th className="text-left px-5 py-3 text-xs font-medium text-secondary-light uppercase tracking-wide">Uptime</th>
                <th className="text-left px-5 py-3 text-xs font-medium text-secondary-light uppercase tracking-wide">SLA</th>
              </tr>
            </thead>
            <tbody>
              {services.map((s) => (
                <tr key={s.id} className="border-b border-neutral-medium last:border-0 hover:bg-surface-hover transition-colors">
                  <td className="px-5 py-3 text-secondary font-medium">{s.name}</td>
                  <td className="px-5 py-3"><StatusBadge status={s.status} /></td>
                  <td className="px-5 py-3 text-secondary-light">{s.latency != null ? `${s.latency}ms` : "—"}</td>
                  <td className="px-5 py-3 text-secondary-light">{s.uptime}%</td>
                  <td className="px-5 py-3">
                    {s.sla_target != null ? (
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                        s.sla_met ? "bg-success/15 text-success" : "bg-error/15 text-error"
                      }`}>
                        {s.sla_met ? "✓" : "✗"} {s.sla_target}%
                      </span>
                    ) : (
                      <span className="text-secondary-light">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="p-6"><EmptyState message="No services registered" /></div>
        )}
      </div>

      {/* HEATMAP */}
      <UptimeHeatmap days={period} />
    </div>
  );
}

/* ── Sub-components ── */

function KpiCard({ label, value, color }: { label: string; value: string | number; color: "green" | "red" | "yellow" | "gray" | "blue" }) {
  const colors = {
    green: "text-success",
    red: "text-error",
    yellow: "text-warning",
    gray: "text-secondary-light",
    blue: "text-blue-500",
  };
  return (
    <div className="bg-surface border border-neutral-medium rounded-xl p-4 space-y-1">
      <p className="text-xs font-medium text-secondary-light uppercase tracking-wide">{label}</p>
      <p className={`text-2xl font-bold ${colors[color]}`}>{value}</p>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    UP: "bg-success/15 text-success",
    DOWN: "bg-error/15 text-error",
    DEGRADED: "bg-warning/15 text-warning",
    PAUSED: "bg-neutral-medium text-secondary-light",
    MAINTENANCE: "bg-blue-500/15 text-blue-500",
  };
  return (
    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${styles[status] ?? "bg-neutral-medium text-secondary-light"}`}>
      {status}
    </span>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex items-center justify-center h-full text-secondary-light text-sm">
      {message}
    </div>
  );
}

/* ── Uptime Heatmap ── */

interface HeatmapService { id: number; name: string; uptimes: (number | null)[]; }
interface HeatmapData { days: string[]; services: HeatmapService[]; }

interface TooltipState { x: number; y: number; date: string; service: string; uptime: number | null; }

const CELL = 10;
const GAP = 2;
const CELL_TOTAL = CELL + GAP;
const NAME_W = 120;

function cellClass(uptime: number | null): string {
  if (uptime === null) return "bg-neutral-medium/30";
  if (uptime >= 100)   return "bg-success";
  if (uptime >= 99)    return "bg-success/80";
  if (uptime >= 95)    return "bg-success/60";
  if (uptime >= 80)    return "bg-success/40";
  if (uptime >= 50)    return "bg-warning/70";
  if (uptime > 0)      return "bg-error/50";
  return "bg-error";
}

function tooltipColor(uptime: number | null): string {
  if (uptime === null) return "text-secondary-light";
  if (uptime >= 95) return "text-success";
  if (uptime >= 50) return "text-warning";
  return "text-error";
}

function UptimeHeatmap({ days }: { days: number }) {
  const [heatmap, setHeatmap] = useState<HeatmapData | null>(null);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setHeatmap(null);
    api.get<HeatmapData>(`/api/v1/analytics/heatmap?days=${days}`)
      .then((r) => setHeatmap(r.data))
      .catch(() => {});
  }, [days]);

  const monthLabels = useMemo(() => {
    if (!heatmap) return [];
    const labels: { label: string; index: number }[] = [];
    heatmap.days.forEach((d, i) => {
      const date = new Date(d + "T00:00:00");
      if (date.getDate() === 1 || i === 0) {
        labels.push({
          label: date.toLocaleDateString("en-US", { month: "short" }),
          index: i,
        });
      }
    });
    return labels;
  }, [heatmap]);

  return (
    <div className="bg-surface border border-neutral-medium rounded-xl p-5">
      <div className="mb-4">
        <h2 className="text-sm font-semibold text-secondary">
          {days === 1 ? "24h" : `${days}-day`} uptime heatmap
        </h2>
        <p className="text-xs text-secondary-light mt-0.5">
          Daily uptime per service — last {days === 1 ? "24 hours" : `${days} days`}
        </p>
      </div>

      {!heatmap ? (
        <div className="h-24 flex items-center justify-center text-secondary-light text-sm">Loading…</div>
      ) : heatmap.services.length === 0 ? (
        <div className="h-24 flex items-center justify-center text-secondary-light text-sm">No services registered</div>
      ) : (
        <div ref={containerRef} className="overflow-x-auto">
          <div style={{ minWidth: NAME_W + days * CELL_TOTAL }}>

            {/* Month labels */}
            <div className="relative h-4 mb-1" style={{ marginLeft: NAME_W }}>
              {monthLabels.map(({ label, index }) => (
                <span
                  key={`${label}-${index}`}
                  className="absolute text-[10px] text-secondary-light"
                  style={{ left: index * CELL_TOTAL }}
                >
                  {label}
                </span>
              ))}
            </div>

            {/* Rows */}
            <div className="space-y-0.5">
              {heatmap.services.map((svc) => (
                <div key={svc.id} className="flex items-center">
                  <span
                    className="text-[11px] text-secondary-light text-right truncate pr-2 flex-shrink-0"
                    style={{ width: NAME_W }}
                    title={svc.name}
                  >
                    {svc.name}
                  </span>
                  <div className="flex flex-shrink-0" style={{ gap: GAP }}>
                    {svc.uptimes.map((uptime, i) => (
                      <div
                        key={i}
                        className={`rounded-sm flex-shrink-0 ${cellClass(uptime)}`}
                        style={{ width: CELL, height: CELL }}
                        onMouseMove={(e) =>
                          setTooltip({ x: e.clientX, y: e.clientY, date: heatmap.days[i], service: svc.name, uptime })
                        }
                        onMouseLeave={() => setTooltip(null)}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Legend */}
            <div className="flex items-center gap-1.5 mt-4 justify-end">
              <span className="text-[10px] text-secondary-light">Less</span>
              {[null, 0, 50, 80, 95, 99, 100].map((v) => (
                <div
                  key={String(v)}
                  className={`rounded-sm ${cellClass(v)}`}
                  style={{ width: CELL, height: CELL }}
                  title={v === null ? "No data" : `${v}%`}
                />
              ))}
              <span className="text-[10px] text-secondary-light">More</span>
            </div>

          </div>
        </div>
      )}

      {/* Tooltip (portal-style fixed) */}
      {tooltip && (
        <div
          className="fixed z-50 pointer-events-none bg-surface border border-neutral-medium rounded-lg shadow-lg px-3 py-2 text-xs"
          style={{ left: tooltip.x + 12, top: tooltip.y - 56 }}
        >
          <p className="font-medium text-secondary truncate max-w-[160px]">{tooltip.service}</p>
          <p className="text-secondary-light">{tooltip.date}</p>
          <p className={`font-semibold mt-0.5 ${tooltipColor(tooltip.uptime)}`}>
            {tooltip.uptime === null ? "No data" : `${tooltip.uptime.toFixed(1)}% uptime`}
          </p>
        </div>
      )}
    </div>
  );
}
