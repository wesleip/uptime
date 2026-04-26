import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import api from "../../services/api";

interface ServiceStatus {
  id: number;
  name: string;
  status: string;
  latency: number | null;
  lastCheck: string | null;
  ssl_days: number | null;
  domain_days: number | null;
}

interface PageData {
  title: string;
  description: string;
  services: ServiceStatus[];
  generated_at: string;
}

const statusConfig: Record<string, { dot: string; badge: string }> = {
  UP:          { dot: "bg-success animate-pulse", badge: "bg-success/10 text-success" },
  DOWN:        { dot: "bg-error",                 badge: "bg-error/10 text-error" },
  DEGRADED:    { dot: "bg-warning animate-pulse", badge: "bg-warning/10 text-warning" },
  PAUSED:      { dot: "bg-neutral-medium",        badge: "bg-neutral-light text-secondary-light" },
  MAINTENANCE: { dot: "bg-blue-400",              badge: "bg-blue-500/15 text-blue-500" },
};

export default function StatusPage() {
  const { slug } = useParams<{ slug: string }>();
  const [data, setData] = useState<PageData | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    api.get(`/api/v1/public/status/${slug}`)
      .then((r) => setData(r.data))
      .catch(() => setError(true));

    const id = setInterval(() =>
      api.get(`/api/v1/public/status/${slug}`).then((r) => setData(r.data)).catch(() => {}),
      30000
    );
    return () => clearInterval(id);
  }, [slug]);

  if (error) return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <p className="text-secondary-light">Status page not found.</p>
    </div>
  );

  if (!data) return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <p className="text-secondary-light text-sm">Loading...</p>
    </div>
  );

  const allUp = data.services.every((s) => s.status === "UP");
  const anyDown = data.services.some((s) => s.status === "DOWN");

  return (
    <div className="min-h-screen bg-background px-4 py-12">
      <div className="max-w-2xl mx-auto space-y-8">
        {/* Header */}
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-bold text-secondary">{data.title}</h1>
          {data.description && (
            <p className="text-secondary-light text-sm">{data.description}</p>
          )}
          <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium mt-4 ${
            anyDown ? "bg-error/10 text-error" : allUp ? "bg-success/10 text-success" : "bg-warning/10 text-warning"
          }`}>
            <span className={`w-2 h-2 rounded-full ${anyDown ? "bg-error" : allUp ? "bg-success animate-pulse" : "bg-warning"}`} />
            {anyDown ? "Partial outage" : allUp ? "All systems operational" : "Degraded performance"}
          </div>
        </div>

        {/* Services */}
        <div className="bg-surface border border-neutral-medium rounded-xl overflow-hidden">
          {data.services.map((svc, i) => {
            const cfg = statusConfig[svc.status] ?? statusConfig.PAUSED;
            return (
              <div key={svc.id} className={`flex items-center justify-between px-5 py-4 ${
                i !== data.services.length - 1 ? "border-b border-neutral-medium" : ""
              }`}>
                <div className="flex items-center gap-3">
                  <span className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${cfg.dot}`} />
                  <div>
                    <p className="text-sm font-medium text-secondary">{svc.name}</p>
                    <div className="flex gap-2 mt-0.5 flex-wrap">
                      {svc.ssl_days !== null && svc.ssl_days <= 30 && (
                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                          svc.ssl_days <= 7 ? "bg-error/15 text-error" : "bg-warning/15 text-warning"
                        }`}>SSL {svc.ssl_days}d</span>
                      )}
                      {svc.domain_days !== null && svc.domain_days <= 30 && (
                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                          svc.domain_days <= 7 ? "bg-error/15 text-error" : "bg-warning/15 text-warning"
                        }`}>Domain {svc.domain_days}d</span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {svc.latency !== null && (
                    <span className="text-xs text-secondary-light tabular-nums">{svc.latency}ms</span>
                  )}
                  <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${cfg.badge}`}>
                    {svc.status}
                  </span>
                </div>
              </div>
            );
          })}
          {data.services.length === 0 && (
            <div className="px-5 py-8 text-center text-secondary-light text-sm">
              No services configured.
            </div>
          )}
        </div>

        <p className="text-center text-xs text-secondary-light">
          Last updated {new Date(data.generated_at).toLocaleTimeString()}
        </p>
      </div>
    </div>
  );
}
