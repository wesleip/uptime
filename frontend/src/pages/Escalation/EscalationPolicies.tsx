import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import api from "../../services/api";

interface EscalationStep {
  step_order: number;
  delay_minutes: number;
  channel: string;
  target: string;
}

interface EscalationPolicy {
  id: number;
  name: string;
  service_id: number | null;
  enabled: boolean;
  steps: EscalationStep[];
}

interface Service {
  id: number;
  name: string;
}

const CHANNELS = ["slack", "discord", "teams", "telegram", "email", "webhook"] as const;
type Channel = typeof CHANNELS[number];

const CHANNEL_PLACEHOLDERS: Record<Channel, string> = {
  slack: "https://hooks.slack.com/services/...",
  discord: "https://discord.com/api/webhooks/...",
  teams: "https://outlook.office.com/webhook/...",
  telegram: "Chat ID (leave blank to use global)",
  email: "ops@example.com",
  webhook: "https://example.com/webhook",
};

const CHANNEL_HINTS: Record<Channel, string> = {
  slack: "Slack webhook URL (blank = use global)",
  discord: "Discord webhook URL (blank = use global)",
  teams: "Teams Incoming Webhook URL (blank = use global)",
  telegram: "Chat ID override (blank = use global)",
  email: "Email address (blank = use global)",
  webhook: "Custom webhook URL",
};

function emptyStep(order: number): EscalationStep {
  return { step_order: order, delay_minutes: 5, channel: "email", target: "" };
}

function emptyPolicy(): Omit<EscalationPolicy, "id"> {
  return { name: "", service_id: null, enabled: true, steps: [emptyStep(1)] };
}

export default function EscalationPolicies() {
  const [policies, setPolicies] = useState<EscalationPolicy[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyPolicy());
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      const [pRes, sRes] = await Promise.all([
        api.get("/api/v1/escalation-policies/"),
        api.get("/api/v1/services/"),
      ]);
      setPolicies(pRes.data);
      setServices((sRes.data.services ?? []).map((s: any) => ({ id: s.id, name: s.name })));
    } catch {
      toast.error("Failed to load escalation policies");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  function openCreate() {
    setEditingId(null);
    setForm(emptyPolicy());
    setModalOpen(true);
  }

  function openEdit(p: EscalationPolicy) {
    setEditingId(p.id);
    setForm({ name: p.name, service_id: p.service_id, enabled: p.enabled, steps: [...p.steps] });
    setModalOpen(true);
  }

  async function handleDelete(id: number) {
    if (!confirm("Delete this escalation policy?")) return;
    try {
      await api.delete(`/api/v1/escalation-policies/${id}`);
      toast.success("Policy deleted");
      load();
    } catch {
      toast.error("Failed to delete policy");
    }
  }

  async function handleSave() {
    if (!form.name.trim()) { toast.error("Policy name is required"); return; }
    if (form.steps.length === 0) { toast.error("At least one step is required"); return; }

    setSaving(true);
    try {
      const payload = {
        ...form,
        steps: form.steps.map((s, i) => ({ ...s, step_order: i + 1 })),
      };
      if (editingId !== null) {
        await api.put(`/api/v1/escalation-policies/${editingId}`, payload);
        toast.success("Policy updated");
      } else {
        await api.post("/api/v1/escalation-policies/", payload);
        toast.success("Policy created");
      }
      setModalOpen(false);
      load();
    } catch (e: any) {
      toast.error(e?.response?.data?.detail || "Failed to save policy");
    } finally {
      setSaving(false);
    }
  }

  function setStep(idx: number, patch: Partial<EscalationStep>) {
    setForm(f => ({
      ...f,
      steps: f.steps.map((s, i) => i === idx ? { ...s, ...patch } : s),
    }));
  }

  function addStep() {
    setForm(f => ({
      ...f,
      steps: [...f.steps, emptyStep(f.steps.length + 1)],
    }));
  }

  function removeStep(idx: number) {
    setForm(f => ({
      ...f,
      steps: f.steps.filter((_, i) => i !== idx),
    }));
  }

  function serviceName(id: number | null) {
    if (id === null) return "Global (all services)";
    return services.find(s => s.id === id)?.name ?? `Service #${id}`;
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-secondary-light text-sm">
        Loading…
      </div>
    );
  }

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-semibold text-secondary">Escalation Policies</h1>
          <p className="text-sm text-secondary-light mt-0.5">
            Automatically re-notify via additional channels when an alert goes unacknowledged.
          </p>
        </div>
        <button
          onClick={openCreate}
          className="px-4 py-2 text-sm rounded-lg bg-primary text-white hover:bg-primary/90 transition-colors font-medium"
        >
          + New Policy
        </button>
      </div>

      {policies.length === 0 ? (
        <div className="rounded-xl border border-neutral-medium bg-surface p-12 text-center text-secondary-light text-sm">
          No escalation policies yet. Create one to start escalating unacknowledged alerts.
        </div>
      ) : (
        <div className="space-y-3">
          {policies.map(p => (
            <div
              key={p.id}
              className="rounded-xl border border-neutral-medium bg-surface p-4 flex items-start justify-between gap-4"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium text-secondary">{p.name}</span>
                  {!p.enabled && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-neutral-medium text-secondary-light font-medium uppercase tracking-wide">
                      disabled
                    </span>
                  )}
                  <span className="text-xs text-secondary-light">
                    {serviceName(p.service_id)}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {p.steps.map((s, i) => (
                    <span
                      key={i}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-neutral-light text-xs text-secondary"
                    >
                      <span className="font-medium text-secondary-light">+{s.delay_minutes}m</span>
                      <span className="capitalize">{s.channel}</span>
                      {s.target && (
                        <span className="text-secondary-light truncate max-w-32">{s.target}</span>
                      )}
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex gap-2 flex-shrink-0">
                <button
                  onClick={() => openEdit(p)}
                  className="px-3 py-1.5 text-xs rounded-lg bg-neutral-light text-secondary hover:bg-neutral-medium transition-colors"
                >
                  Edit
                </button>
                <button
                  onClick={() => handleDelete(p.id)}
                  className="px-3 py-1.5 text-xs rounded-lg bg-error/10 text-error hover:bg-error/20 transition-colors"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-surface rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-neutral-medium flex-shrink-0">
              <h2 className="text-base font-semibold text-secondary">
                {editingId !== null ? "Edit Escalation Policy" : "New Escalation Policy"}
              </h2>
            </div>

            <div className="px-6 py-4 overflow-y-auto flex-1 space-y-4">
              {/* Name */}
              <div>
                <label className="text-xs text-secondary-light mb-1 block font-medium uppercase tracking-wide">
                  Policy name
                </label>
                <input
                  value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Critical Services On-Call"
                  className="w-full p-2 text-sm rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
                />
              </div>

              {/* Service */}
              <div>
                <label className="text-xs text-secondary-light mb-1 block font-medium uppercase tracking-wide">
                  Apply to service
                </label>
                <select
                  value={form.service_id ?? ""}
                  onChange={e => setForm(f => ({ ...f, service_id: e.target.value === "" ? null : Number(e.target.value) }))}
                  className="w-full p-2 text-sm rounded-lg bg-neutral-light text-secondary focus:outline-none focus:ring-1 focus:ring-primary/40"
                >
                  <option value="">Global — applies to all services without a specific policy</option>
                  {services.map(s => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>

              {/* Enabled */}
              <div className="flex items-center gap-2">
                <input
                  id="enabled"
                  type="checkbox"
                  checked={form.enabled}
                  onChange={e => setForm(f => ({ ...f, enabled: e.target.checked }))}
                  className="rounded accent-primary"
                />
                <label htmlFor="enabled" className="text-sm text-secondary">Enabled</label>
              </div>

              {/* Steps */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs text-secondary-light font-medium uppercase tracking-wide">
                    Escalation steps
                  </label>
                  <button
                    onClick={addStep}
                    className="text-xs text-primary hover:text-primary/80 font-medium"
                  >
                    + Add step
                  </button>
                </div>
                <p className="text-xs text-secondary-light mb-3">
                  Each step fires after the specified delay if the alert remains unacknowledged.
                  Delay is relative to the previous step (or alert creation for step 1).
                </p>

                {form.steps.length === 0 && (
                  <p className="text-sm text-secondary-light text-center py-4">
                    No steps yet — add at least one.
                  </p>
                )}

                <div className="space-y-3">
                  {form.steps.map((step, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-neutral-medium bg-neutral-light/50 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-secondary-light">
                          Step {idx + 1}
                        </span>
                        <button
                          onClick={() => removeStep(idx)}
                          className="text-xs text-error hover:text-error/80"
                        >
                          Remove
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-xs text-secondary-light mb-1 block">
                            Delay (minutes)
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={step.delay_minutes}
                            onChange={e => setStep(idx, { delay_minutes: Math.max(1, Number(e.target.value)) })}
                            className="w-full p-2 text-sm rounded-lg bg-neutral-light text-secondary focus:outline-none focus:ring-1 focus:ring-primary/40"
                          />
                        </div>
                        <div>
                          <label className="text-xs text-secondary-light mb-1 block">
                            Channel
                          </label>
                          <select
                            value={step.channel}
                            onChange={e => setStep(idx, { channel: e.target.value, target: "" })}
                            className="w-full p-2 text-sm rounded-lg bg-neutral-light text-secondary focus:outline-none focus:ring-1 focus:ring-primary/40 capitalize"
                          >
                            {CHANNELS.map(c => (
                              <option key={c} value={c} className="capitalize">{c}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="text-xs text-secondary-light mb-1 block">
                          Target — {CHANNEL_HINTS[step.channel as Channel]}
                        </label>
                        <input
                          value={step.target}
                          onChange={e => setStep(idx, { target: e.target.value })}
                          placeholder={CHANNEL_PLACEHOLDERS[step.channel as Channel]}
                          className="w-full p-2 text-sm rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-neutral-medium flex justify-end gap-2 flex-shrink-0">
              <button
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-sm rounded-lg bg-neutral-light text-secondary hover:bg-neutral-medium transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="px-4 py-2 text-sm rounded-lg bg-primary text-white hover:bg-primary/90 transition-colors font-medium disabled:opacity-50"
              >
                {saving ? "Saving…" : editingId !== null ? "Save changes" : "Create policy"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
