import { useState } from "react";
import { IconSettings } from "@tabler/icons-react";

interface Field {
  key: "check_interval" | "timeout" | "max_retries" | "up_latency" | "degraded_latency";
  label: string;
  unit: string;
  min: number;
  placeholder: string;
}

const FIELDS: Field[] = [
  { key: "check_interval", label: "Check interval",    unit: "s",  min: 5,   placeholder: "30" },
  { key: "timeout",        label: "Timeout",           unit: "s",  min: 1,   placeholder: "10" },
  { key: "max_retries",    label: "Max retries",       unit: "",   min: 0,   placeholder: "3"  },
  { key: "up_latency",     label: "Up threshold",      unit: "ms", min: 1,   placeholder: "200" },
  { key: "degraded_latency", label: "Degraded threshold", unit: "ms", min: 1, placeholder: "1000" },
];

interface Props {
  isOpen: boolean;
  count: number;
  onClose: () => void;
  onApply: (config: Record<string, number>) => void;
}

export default function BulkConfigModal({ isOpen, count, onClose, onApply }: Props) {
  const [enabled, setEnabled] = useState<Record<string, boolean>>({});
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState("");

  if (!isOpen) return null;

  function toggleField(key: string) {
    setEnabled((p) => ({ ...p, [key]: !p[key] }));
    setError("");
  }

  function handleApply() {
    const config: Record<string, number> = {};
    for (const f of FIELDS) {
      if (!enabled[f.key]) continue;
      const n = parseInt(values[f.key] ?? "", 10);
      if (isNaN(n) || n < f.min) {
        setError(`"${f.label}" must be a number ≥ ${f.min}.`);
        return;
      }
      config[f.key] = n;
    }
    if (Object.keys(config).length === 0) {
      setError("Select at least one field to apply.");
      return;
    }
    if (
      config.up_latency !== undefined &&
      config.degraded_latency !== undefined &&
      config.degraded_latency <= config.up_latency
    ) {
      setError("Degraded threshold must be greater than Up threshold.");
      return;
    }
    onApply(config);
    setEnabled({});
    setValues({});
    setError("");
  }

  function handleClose() {
    setEnabled({});
    setValues({});
    setError("");
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={handleClose} />
      <div className="relative w-full max-w-sm bg-surface border border-neutral-medium rounded-xl shadow-xl p-6">
        <div className="flex items-center gap-2 mb-4">
          <IconSettings size={18} className="text-primary" />
          <h2 className="text-base font-semibold text-secondary">
            Bulk configure — {count} service{count !== 1 ? "s" : ""}
          </h2>
        </div>

        <p className="text-xs text-secondary-light mb-4">
          Check the fields you want to override. Unchecked fields are left unchanged.
        </p>

        <div className="space-y-3">
          {FIELDS.map((f) => (
            <div key={f.key} className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => toggleField(f.key)}
                className={`w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 transition-colors ${
                  enabled[f.key]
                    ? "bg-primary border-primary"
                    : "border-neutral-medium bg-neutral-light"
                }`}
              >
                {enabled[f.key] && (
                  <svg className="w-2.5 h-2.5 text-white" viewBox="0 0 10 10" fill="none">
                    <path d="M1.5 5l2.5 2.5 4.5-4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </button>
              <label
                className={`text-sm flex-1 cursor-pointer select-none ${enabled[f.key] ? "text-secondary" : "text-secondary-light"}`}
                onClick={() => toggleField(f.key)}
              >
                {f.label}
              </label>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={f.min}
                  disabled={!enabled[f.key]}
                  value={values[f.key] ?? ""}
                  onChange={(e) => setValues((p) => ({ ...p, [f.key]: e.target.value }))}
                  placeholder={f.placeholder}
                  className="w-20 p-1.5 text-sm rounded-md bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40 disabled:opacity-40 text-right"
                />
                {f.unit && (
                  <span className="text-xs text-secondary-light w-6">{f.unit}</span>
                )}
              </div>
            </div>
          ))}
        </div>

        {error && <p className="mt-3 text-xs text-error">{error}</p>}

        <div className="flex justify-end gap-2 mt-6">
          <button
            onClick={handleClose}
            className="px-4 py-2 text-sm rounded-lg bg-neutral-light text-secondary hover:bg-neutral-medium transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleApply}
            className="px-4 py-2 text-sm rounded-lg bg-primary text-white hover:bg-primary-dark transition-colors"
          >
            Apply to {count}
          </button>
        </div>
      </div>
    </div>
  );
}
