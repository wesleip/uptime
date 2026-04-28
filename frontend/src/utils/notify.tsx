import toast from "react-hot-toast";
import {
  IconCircleArrowDown,
  IconAlertTriangle,
  IconCircleArrowUp,
  IconPlayerPause,
  IconPlayerPlay,
  IconTool,
  IconUserPlus,
  IconPencil,
  IconCircleCheck,
  IconAlertCircle,
} from "@tabler/icons-react";
import type { TablerIcon } from "@tabler/icons-react";

export interface NotifyConfig {
  Icon: TablerIcon;
  color: string;
  defaultSubtitle: string;
}

export const CONFIGS: Record<string, NotifyConfig> = {
  DOWN:         { Icon: IconCircleArrowDown, color: "#ef4444", defaultSubtitle: "serviço caiu"           },
  DEGRADED:     { Icon: IconAlertTriangle,   color: "#f59e0b", defaultSubtitle: "desempenho degradado"    },
  UP:           { Icon: IconCircleArrowUp,   color: "#22c55e", defaultSubtitle: "voltou ao normal"        },
  PAUSED:       { Icon: IconPlayerPause,     color: "#9ca3af", defaultSubtitle: "monitoramento pausado"   },
  RESUMED:      { Icon: IconPlayerPlay,      color: "#3b82f6", defaultSubtitle: "monitoramento retomado"  },
  MAINTENANCE:  { Icon: IconTool,            color: "#6366f1", defaultSubtitle: "em manutenção"           },
  user_created: { Icon: IconUserPlus,        color: "#8b5cf6", defaultSubtitle: "usuário criado"          },
  user_updated: { Icon: IconPencil,          color: "#6366f1", defaultSubtitle: "usuário atualizado"      },
  success:      { Icon: IconCircleCheck,     color: "#22c55e", defaultSubtitle: ""                        },
  error:        { Icon: IconAlertCircle,     color: "#ef4444", defaultSubtitle: ""                        },
};

type StoreFn = (n: { title: string; subtitle: string; type: string; timestamp: string }) => void;
let _storeFn: StoreFn | null = null;
export function _registerStore(fn: StoreFn) { _storeFn = fn; }

export function notify(title: string, subtitle: string, type = "success") {
  _storeFn?.({ title, subtitle, type, timestamp: new Date().toISOString() });
  const cfg = CONFIGS[type] ?? CONFIGS.success;

  toast.custom(
    (t) => {
      const { Icon: IconComponent } = cfg;
      return (
        <div
          onClick={() => toast.dismiss(t.id)}
          style={{
            opacity: t.visible ? 1 : 0,
            transform: t.visible ? "translateX(0)" : "translateX(10px)",
            transition: "opacity 180ms ease, transform 180ms ease",
            borderLeft: `4px solid ${cfg.color}`,
          }}
          className="flex items-start gap-2.5 px-3.5 py-3 bg-white dark:bg-zinc-900 rounded-xl shadow-lg border border-neutral-100 dark:border-zinc-800 cursor-pointer select-none min-w-[200px] max-w-[300px]"
        >
          <IconComponent
            style={{ color: cfg.color }}
            className="w-4 h-4 shrink-0 mt-0.5"
            stroke={1.5}
          />
          <div className="flex-1 min-w-0">
            <p className="text-[13px] font-semibold text-gray-800 dark:text-gray-100 leading-snug truncate">
              {title}
            </p>
            {subtitle && (
              <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 leading-snug">
                {subtitle}
              </p>
            )}
          </div>
        </div>
      );
    },
    { duration: 6000 }
  );
}

export function notifyServiceEvent(ev: { service_name: string; type: string }) {
  const cfg = CONFIGS[ev.type];
  if (!cfg) return;
  notify(ev.service_name, cfg.defaultSubtitle, ev.type);
}
