import { useState, useEffect } from "react";
import { IconX, IconChecks, IconCircle, IconCircleCheck, IconBell } from "@tabler/icons-react";
import { useNotifications } from "../../contexts/NotificationContext";
import { CONFIGS } from "../../utils/notify";

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 60) return "agora";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m atrás`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h atrás`;
  return `${Math.floor(h / 24)}d atrás`;
}

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function NotificationPanel({ open, onClose }: Props) {
  const { notifications, unreadCount, toggleRead, markAllRead, removeOne, removeSelected, removeAll } =
    useNotifications();
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!open) {
      setSelectMode(false);
      setSelected(new Set());
    }
  }, [open]);

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function handleRemoveSelected() {
    removeSelected(Array.from(selected));
    setSelected(new Set());
    setSelectMode(false);
  }

  if (!open) return null;

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} />

      <div className="fixed top-16 right-0 z-50 w-80 sm:w-96 h-[calc(100vh-4rem)] bg-surface border-l border-neutral-medium shadow-2xl flex flex-col">
        {/* HEADER */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-medium shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-secondary">Notificações</span>
            {unreadCount > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-primary text-white leading-none">
                {unreadCount}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            {unreadCount > 0 && (
              <button
                onClick={markAllRead}
                title="Marcar todas como lida"
                className="p-1.5 rounded-lg text-secondary-light hover:text-secondary hover:bg-neutral-light transition-colors"
              >
                <IconChecks className="w-4 h-4" stroke={1.5} />
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-secondary-light hover:text-secondary hover:bg-neutral-light transition-colors"
            >
              <IconX className="w-4 h-4" stroke={1.5} />
            </button>
          </div>
        </div>

        {/* LIST */}
        <div className="flex-1 overflow-y-auto">
          {notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full gap-2 text-secondary-light">
              <IconBell className="w-8 h-8 opacity-30" stroke={1} />
              <p className="text-sm">Sem notificações</p>
            </div>
          ) : (
            <ul>
              {notifications.map((n) => {
                const cfg = CONFIGS[n.type] ?? CONFIGS.success;
                const IconComponent = cfg.Icon;
                const isSelected = selected.has(n.id);

                return (
                  <li
                    key={n.id}
                    className={`group flex items-start gap-3 px-4 py-3 border-b border-neutral-medium last:border-0 transition-colors ${
                      !n.read ? "bg-primary/[0.04]" : ""
                    } ${isSelected ? "bg-primary/10" : ""}`}
                  >
                    {selectMode && (
                      <button onClick={() => toggleSelect(n.id)} className="shrink-0 mt-0.5">
                        {isSelected ? (
                          <IconCircleCheck className="w-4 h-4 text-primary" stroke={1.5} />
                        ) : (
                          <IconCircle className="w-4 h-4 text-secondary-light" stroke={1.5} />
                        )}
                      </button>
                    )}

                    <div className="shrink-0 mt-0.5" style={{ color: cfg.color }}>
                      <IconComponent className="w-4 h-4" stroke={1.5} />
                    </div>

                    <div
                      className="flex-1 min-w-0 cursor-pointer"
                      onClick={() => !selectMode && toggleRead(n.id)}
                    >
                      <p
                        className={`text-[13px] leading-snug truncate ${
                          n.read ? "text-secondary-light" : "text-secondary font-medium"
                        }`}
                      >
                        {n.title}
                      </p>
                      {n.subtitle && (
                        <p className="text-[11px] text-secondary-light mt-0.5 leading-snug">
                          {n.subtitle}
                        </p>
                      )}
                      <p className="text-[10px] text-secondary-light mt-1">{relativeTime(n.timestamp)}</p>
                    </div>

                    {!selectMode && (
                      <button
                        onClick={() => removeOne(n.id)}
                        className="shrink-0 p-1 rounded text-secondary-light hover:text-error hover:bg-error/10 transition-colors opacity-0 group-hover:opacity-100"
                      >
                        <IconX className="w-3.5 h-3.5" stroke={1.5} />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* FOOTER */}
        {notifications.length > 0 && (
          <div className="flex items-center justify-between px-4 py-2.5 border-t border-neutral-medium shrink-0">
            {selectMode ? (
              <>
                <span className="text-xs text-secondary-light">{selected.size} selecionada(s)</span>
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      setSelectMode(false);
                      setSelected(new Set());
                    }}
                    className="px-3 py-1 text-xs rounded-lg bg-neutral-light text-secondary hover:bg-neutral-medium transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={handleRemoveSelected}
                    disabled={selected.size === 0}
                    className="px-3 py-1 text-xs rounded-lg bg-error/10 text-error hover:bg-error/20 disabled:opacity-40 transition-colors"
                  >
                    Remover
                  </button>
                </div>
              </>
            ) : (
              <>
                <button
                  onClick={() => setSelectMode(true)}
                  className="text-xs text-secondary-light hover:text-secondary transition-colors"
                >
                  Selecionar
                </button>
                <button
                  onClick={removeAll}
                  className="px-3 py-1 text-xs rounded-lg bg-neutral-light text-secondary-light hover:bg-error/10 hover:text-error transition-colors"
                >
                  Limpar tudo
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </>
  );
}
