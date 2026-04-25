import { useEffect, useState } from "react";
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer,
  CartesianGrid, PieChart, Pie, Cell, Legend,
} from "recharts";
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
interface ServiceRow { id: number; name: string; url: string; status: string; latency: number | null; uptime: number; }
interface DistributionEntry { name: string; value: number; }
interface AnalyticsData {
  kpis: Kpis;
  latency_over_time: LatencyPoint[];
  incidents: Incident[];
  services: ServiceRow[];
  health_distribution: DistributionEntry[];
}

const COLORS = ["#22c55e", "#f59e0b", "#ef4444", "#64748b"];

export default function Analytics() {
  const { dark } = useTheme();
  const [data, setData] = useState<AnalyticsData | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const res = await api.get<AnalyticsData>("/api/v1/analytics/");
        setData(res.data);
      } catch { /* keep previous data */ }
    };
    fetchData();
    const interval = setInterval(fetchData, 5000);
    return () => clearInterval(interval);
  }, []);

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
      <div>
        <h1 className="text-2xl font-semibold text-secondary">Analytics</h1>
        <p className="text-sm text-secondary-light mt-1">
          Health metrics and incident history across all services
        </p>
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
        <div className="bg-surface border border-neutral-medium rounded-xl p-5">
          <h2 className="text-sm font-semibold text-secondary mb-4">Incident timeline</h2>
          {incidents.length > 0 ? (
            <div className="space-y-2">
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
              </tr>
            </thead>
            <tbody>
              {services.map((s) => (
                <tr key={s.id} className="border-b border-neutral-medium last:border-0 hover:bg-surface-hover transition-colors">
                  <td className="px-5 py-3 text-secondary font-medium">{s.name}</td>
                  <td className="px-5 py-3"><StatusBadge status={s.status} /></td>
                  <td className="px-5 py-3 text-secondary-light">{s.latency != null ? `${s.latency}ms` : "—"}</td>
                  <td className="px-5 py-3 text-secondary-light">{s.uptime}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="p-6"><EmptyState message="No services registered" /></div>
        )}
      </div>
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
