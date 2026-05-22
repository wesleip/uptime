import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import api from "../../services/api";
import { useTheme } from "../../contexts/ThemeContext";

/* ================= TYPES ================= */

interface SettingsData {
  check_interval: number;
  timeout: number;
  max_retries: number;
  up_latency: number;
  degraded_latency: number;
  webhook_url: string;
  notify_down: boolean;
  notify_degraded: boolean;
  notify_recovery: boolean;
  slack_webhook_url: string;
  discord_webhook_url: string;
  teams_webhook_url: string;
  check_retention_days: number;
  webhook_template: string;
  enable_anomaly_detection: boolean;
  global_blackout: boolean;
  notify_email: string;
  telegram_bot_token: string;
  telegram_chat_id: string;
  pagerduty_key: string;
  opsgenie_key: string;
  weekly_report_enabled: boolean;
  screenshot_on_failure: boolean;
}

type SaveState = "idle" | "saving" | "saved" | "error";

/* ================= COMPONENT ================= */

interface ApiKey {
  id: number;
  name: string;
  created_at: string;
  expires_at: string | null;
  last_used_at: string | null;
  is_active: boolean;
}

export default function Settings() {
  const { dark, toggleTheme } = useTheme();
  const [form, setForm] = useState<SettingsData | null>(null);
  const [monitorSave, setMonitorSave] = useState<SaveState>("idle");
  const [notifSave, setNotifSave] = useState<SaveState>("idle");
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [pwForm, setPwForm] = useState({ current_password: "", new_password: "", confirm: "" });
  const [pwLoading, setPwLoading] = useState(false);
  const [overrideCount, setOverrideCount] = useState<number | null>(null);
  const [clearingOverrides, setClearingOverrides] = useState(false);
  const [showClearOverridesConfirm, setShowClearOverridesConfirm] = useState(false);

  const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
  const [newKeyName, setNewKeyName] = useState("");
  const [creatingKey, setCreatingKey] = useState(false);
  const [newKeyValue, setNewKeyValue] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  useEffect(() => {
    api.get<SettingsData>("/api/v1/settings/").then((r) => setForm(r.data));
    api.get<{ count: number }>("/api/v1/settings/service-overrides")
      .then((r) => setOverrideCount(r.data.count))
      .catch(() => {});
    api.get<ApiKey[]>("/api/v1/api-keys/").then((r) => setApiKeys(r.data)).catch(() => {});
  }, []);

  if (!form) {
    return (
      <div className="flex items-center justify-center h-48 text-secondary-light text-sm">
        Loading...
      </div>
    );
  }

  const set = (key: keyof SettingsData, value: unknown) =>
    setForm((prev) => prev ? { ...prev, [key]: value } : prev);

  async function saveAll(setSave: (s: SaveState) => void) {
    setSave("saving");
    try {
      await api.put("/api/v1/settings/", form);
      setSave("saved");
      setTimeout(() => setSave("idle"), 2000);
    } catch {
      setSave("error");
      setTimeout(() => setSave("idle"), 2500);
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (pwForm.new_password !== pwForm.confirm) {
      toast.error("Passwords do not match.");
      return;
    }
    if (pwForm.new_password.length < 8) {
      toast.error("Password must be at least 8 characters.");
      return;
    }
    setPwLoading(true);
    try {
      await api.put("/api/v1/users/me/password", {
        current_password: pwForm.current_password,
        new_password: pwForm.new_password,
      });
      const stored = localStorage.getItem("currentUser");
      if (stored) {
        const user = JSON.parse(stored);
        user.must_change_password = false;
        localStorage.setItem("currentUser", JSON.stringify(user));
      }
      setPwForm({ current_password: "", new_password: "", confirm: "" });
      toast.success("Password changed successfully.");
    } catch (err: any) {
      toast.error(err?.response?.data?.detail ?? "Failed to change password.");
    } finally {
      setPwLoading(false);
    }
  }

  async function createApiKey(e: React.FormEvent) {
    e.preventDefault();
    if (!newKeyName.trim()) return;
    setCreatingKey(true);
    try {
      const r = await api.post<{ id: number; name: string; key: string; created_at: string; expires_at: string | null }>("/api/v1/api-keys/", { name: newKeyName.trim() });
      setNewKeyValue(r.data.key);
      setNewKeyName("");
      const refreshed = await api.get<ApiKey[]>("/api/v1/api-keys/");
      setApiKeys(refreshed.data);
    } catch {
      toast.error("Failed to create API key.");
    } finally {
      setCreatingKey(false);
    }
  }

  async function revokeApiKey(id: number) {
    try {
      await api.delete(`/api/v1/api-keys/${id}`);
      setApiKeys((prev) => prev.filter((k) => k.id !== id));
    } catch {
      toast.error("Failed to revoke API key.");
    }
  }

  async function clearHistory() {
    setClearing(true);
    try {
      await api.delete("/api/v1/settings/history");
    } finally {
      setClearing(false);
      setShowClearConfirm(false);
    }
  }

  async function clearOverrides() {
    setClearingOverrides(true);
    try {
      await api.delete("/api/v1/settings/service-overrides");
      setOverrideCount(0);
    } finally {
      setClearingOverrides(false);
      setShowClearOverridesConfirm(false);
    }
  }

  return (
    <div className="space-y-6">

      {/* ── Header ── */}
      <div>
        <h1 className="text-xl font-semibold text-secondary">Settings</h1>
        <p className="text-sm text-secondary-light">
          Configure monitoring behavior and notifications
        </p>
      </div>

      {/* ── Appearance ── */}
      <Section title="Appearance" description="Customize the interface look and feel">
        <Toggle
          label="Dark mode"
          description="Switch to a darker interface for low-light environments"
          checked={dark}
          onChange={toggleTheme}
        />
      </Section>

      {/* ── Password ── */}
      <Section title="Password" description="Change your account password">
        <form onSubmit={changePassword} className="space-y-3 max-w-sm">
          <Field label="Current password" hint="">
            <input
              type="password"
              required
              value={pwForm.current_password}
              onChange={(e) => setPwForm((p) => ({ ...p, current_password: e.target.value }))}
              className="w-full p-2 text-sm rounded-md bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
            />
          </Field>
          <Field label="New password" hint="Min. 8 characters">
            <input
              type="password"
              required
              minLength={8}
              value={pwForm.new_password}
              onChange={(e) => setPwForm((p) => ({ ...p, new_password: e.target.value }))}
              className="w-full p-2 text-sm rounded-md bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
            />
          </Field>
          <Field label="Confirm new password" hint="">
            <input
              type="password"
              required
              value={pwForm.confirm}
              onChange={(e) => setPwForm((p) => ({ ...p, confirm: e.target.value }))}
              className="w-full p-2 text-sm rounded-md bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
            />
          </Field>
          <div className="pt-1">
            <button
              type="submit"
              disabled={pwLoading}
              className="px-4 py-2 text-sm bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors disabled:opacity-60"
            >
              {pwLoading ? "Saving..." : "Change password"}
            </button>
          </div>
        </form>
      </Section>

      {/* ── API Keys ── */}
      <Section title="API Keys" description="Bearer tokens for CI/CD and automation (Authorization: Bearer upk_...)">

        {/* New key revealed */}
        {newKeyValue && (
          <div className="mb-4 p-3 rounded-lg bg-green-50 border border-green-200 space-y-2">
            <p className="text-xs font-medium text-green-800">Key created — copy it now. It will not be shown again.</p>
            <div className="flex items-center gap-2">
              <code className="flex-1 text-xs font-mono break-all bg-white border border-green-200 rounded px-2 py-1.5 text-green-900 select-all">
                {newKeyValue}
              </code>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(newKeyValue);
                  setCopiedKey(true);
                  setTimeout(() => setCopiedKey(false), 2000);
                }}
                className="shrink-0 px-3 py-1.5 text-xs rounded-md bg-green-600 text-white hover:bg-green-700 transition-colors"
              >
                {copiedKey ? "Copied!" : "Copy"}
              </button>
            </div>
            <button
              onClick={() => setNewKeyValue(null)}
              className="text-xs text-green-700 hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Create form */}
        <form onSubmit={createApiKey} className="flex gap-2 mb-4">
          <input
            type="text"
            value={newKeyName}
            onChange={(e) => setNewKeyName(e.target.value)}
            placeholder="Key name (e.g. CI pipeline)"
            className="flex-1 p-2 text-sm rounded-md bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
          />
          <button
            type="submit"
            disabled={creatingKey || !newKeyName.trim()}
            className="px-4 py-2 text-sm rounded-md bg-primary text-white hover:bg-primary-dark disabled:opacity-50 transition-colors"
          >
            {creatingKey ? "Creating..." : "Create key"}
          </button>
        </form>

        {/* Key list */}
        {apiKeys.length === 0 ? (
          <p className="text-xs text-secondary-light">No API keys yet.</p>
        ) : (
          <div className="space-y-2">
            {apiKeys.map((k) => (
              <div key={k.id} className="flex items-center justify-between py-2 px-3 rounded-md bg-neutral-light">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-secondary truncate">{k.name}</p>
                  <p className="text-xs text-secondary-light">
                    Created {new Date(k.created_at).toLocaleDateString()}
                    {k.last_used_at && (
                      <> · Last used {new Date(k.last_used_at).toLocaleDateString()}</>
                    )}
                    {k.expires_at && (
                      <> · Expires {new Date(k.expires_at).toLocaleDateString()}</>
                    )}
                  </p>
                </div>
                <button
                  onClick={() => revokeApiKey(k.id)}
                  className="ml-4 shrink-0 px-3 py-1 text-xs rounded-md bg-red-50 text-red-600 hover:bg-red-100 transition-colors"
                >
                  Revoke
                </button>
              </div>
            ))}
          </div>
        )}
      </Section>

      {/* ── Monitoring ── */}
      <Section title="Monitoring" description="Control how services are checked">

        {/* Global blackout banner */}
        {form.global_blackout && (
          <div className="mb-4 flex items-start gap-3 p-3 rounded-lg bg-error/10 border border-error/30">
            <span className="text-error text-sm mt-0.5">⛔</span>
            <div>
              <p className="text-sm font-semibold text-error">Global monitoring blackout is active</p>
              <p className="text-xs text-secondary-light mt-0.5">
                Checks are still running but all alerts and notifications are suppressed.
              </p>
            </div>
          </div>
        )}

        <div className="mb-4">
          <Toggle
            label="Global monitoring blackout"
            description="Suppress all alerts and notifications globally. Checks continue running and service status still updates, but no alerts are created and no webhooks/Slack/Discord messages are sent."
            checked={form.global_blackout}
            onChange={(v) => set("global_blackout", v)}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Check interval" unit="seconds" hint="How often each service is polled">
            <NumberInput
              value={form.check_interval}
              min={5} max={300}
              onChange={(v) => set("check_interval", v)}
            />
          </Field>

          <Field label="Request timeout" unit="seconds" hint="Max time to wait for a response">
            <NumberInput
              value={form.timeout}
              min={1} max={30}
              onChange={(v) => set("timeout", v)}
            />
          </Field>

          <Field label="Max retries" unit="attempts" hint="Retries before marking as DOWN">
            <NumberInput
              value={form.max_retries}
              min={1} max={10}
              onChange={(v) => set("max_retries", v)}
            />
          </Field>

          <Field label="Check history retention" unit="days" hint="Checks older than this are deleted automatically. 0 = keep forever">
            <NumberInput
              value={form.check_retention_days}
              min={0} max={3650}
              onChange={(v) => set("check_retention_days", v)}
            />
          </Field>
        </div>

        <div className="mt-4">
          <p className="text-xs font-medium text-secondary-light mb-3 uppercase tracking-wide">
            Latency thresholds
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="UP threshold" unit="ms" hint="Below this → UP">
              <NumberInput
                value={form.up_latency}
                min={50} max={form.degraded_latency - 1}
                onChange={(v) => set("up_latency", v)}
              />
            </Field>

            <Field label="DEGRADED threshold" unit="ms" hint="Above this → DOWN">
              <NumberInput
                value={form.degraded_latency}
                min={form.up_latency + 1} max={5000}
                onChange={(v) => set("degraded_latency", v)}
              />
            </Field>
          </div>

          {/* visual range indicator */}
          <div className="mt-4 flex items-center gap-2 text-xs flex-wrap">
            <span className="px-2 py-1 rounded bg-success/15 text-success font-medium">
              UP &lt; {form.up_latency}ms
            </span>
            <span className="text-secondary-light">→</span>
            <span className="px-2 py-1 rounded bg-warning/15 text-warning font-medium">
              DEGRADED {form.up_latency}–{form.degraded_latency}ms
            </span>
            <span className="text-secondary-light">→</span>
            <span className="px-2 py-1 rounded bg-error/15 text-error font-medium">
              DOWN &gt; {form.degraded_latency}ms
            </span>
          </div>
        </div>

        <div className="mt-4">
          <Toggle
            label="Anomaly detection"
            description="Automatically mark a service DEGRADED when latency exceeds 3× the median of the last 100 checks, regardless of fixed thresholds"
            checked={form.enable_anomaly_detection}
            onChange={(v) => set("enable_anomaly_detection", v)}
          />
        </div>

        {overrideCount !== null && overrideCount > 0 && (
          <div className="mt-4 flex items-start gap-3 p-3 rounded-lg bg-warning/10 border border-warning/30">
            <span className="text-warning text-sm mt-0.5">⚠</span>
            <div className="flex-1 min-w-0">
              <p className="text-sm text-secondary">
                <span className="font-medium">{overrideCount} {overrideCount === 1 ? "service has" : "services have"} per-service overrides</span>
                {" "}and will ignore these global settings.
              </p>
              <button
                onClick={() => setShowClearOverridesConfirm(true)}
                className="mt-1.5 text-xs text-warning underline hover:no-underline"
              >
                Apply global settings to all services
              </button>
            </div>
          </div>
        )}

        <SectionFooter saveState={monitorSave} onSave={() => saveAll(setMonitorSave)} />
      </Section>

      {/* ── Notifications ── */}
      <Section title="Notifications" description="Webhook alerts for status changes">

        <Field label="Webhook URL" hint="Receives a POST with event payload on status changes">
          <input
            type="url"
            value={form.webhook_url}
            onChange={(e) => set("webhook_url", e.target.value)}
            placeholder="https://hooks.example.com/uptime"
            className="w-full p-2 text-sm rounded-md bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
          />
        </Field>

        <Field
          label="Webhook payload template"
          hint={
            <span>
              Custom JSON template sent to the webhook URL. Leave empty to use the default payload.
              Available variables:{" "}
              {["{{service_id}}", "{{url}}", "{{status}}", "{{previous_status}}", "{{timestamp}}"].map((v) => (
                <code key={v} className="mx-0.5 px-1 py-0.5 rounded text-xs bg-neutral-medium font-mono">{v}</code>
              ))}
            </span>
          }
        >
          <textarea
            rows={6}
            value={form.webhook_template}
            onChange={(e) => set("webhook_template", e.target.value)}
            placeholder={`{\n  "text": "{{status}}: {{url}}",\n  "service": "{{service_id}}",\n  "previous": "{{previous_status}}",\n  "at": "{{timestamp}}"\n}`}
            spellCheck={false}
            className="w-full p-2 text-sm rounded-md bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40 font-mono resize-y"
          />
        </Field>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Slack webhook URL" hint="Global Slack notifications (can be overridden per service)">
            <input
              type="url"
              value={form.slack_webhook_url}
              onChange={(e) => set("slack_webhook_url", e.target.value)}
              placeholder="https://hooks.slack.com/services/..."
              className="w-full p-2 text-sm rounded-md bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
            />
          </Field>
          <Field label="Discord webhook URL" hint="Global Discord notifications (can be overridden per service)">
            <input
              type="url"
              value={form.discord_webhook_url}
              onChange={(e) => set("discord_webhook_url", e.target.value)}
              placeholder="https://discord.com/api/webhooks/..."
              className="w-full p-2 text-sm rounded-md bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
            />
          </Field>
          <Field label="Microsoft Teams webhook URL" hint="Global Teams notifications via Incoming Webhook (can be overridden per service)">
            <input
              type="url"
              value={form.teams_webhook_url}
              onChange={(e) => set("teams_webhook_url", e.target.value)}
              placeholder="https://outlook.office.com/webhook/..."
              className="w-full p-2 text-sm rounded-md bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
            />
          </Field>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="PagerDuty routing key" hint="Events API v2 integration key — triggers and auto-resolves incidents">
            <input
              type="password"
              value={form.pagerduty_key}
              onChange={(e) => set("pagerduty_key", e.target.value)}
              placeholder="xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
              className="w-full p-2 text-sm rounded-md bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
            />
          </Field>
          <Field label="OpsGenie API key" hint="OpsGenie API key — creates and auto-closes alerts on recovery">
            <input
              type="password"
              value={form.opsgenie_key}
              onChange={(e) => set("opsgenie_key", e.target.value)}
              placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              className="w-full p-2 text-sm rounded-md bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
            />
          </Field>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Telegram bot token" hint="Bot token from @BotFather — used to send Telegram notifications">
            <input
              type="password"
              value={form.telegram_bot_token}
              onChange={(e) => set("telegram_bot_token", e.target.value)}
              placeholder="123456789:AAFxxxxxxxxxxxxxxxxxxxxxxxx"
              className="w-full p-2 text-sm rounded-md bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
            />
          </Field>
          <Field label="Telegram chat ID" hint="Chat or channel ID where notifications are delivered (e.g. -100123456789)">
            <input
              type="text"
              value={form.telegram_chat_id}
              onChange={(e) => set("telegram_chat_id", e.target.value)}
              placeholder="-100123456789"
              className="w-full p-2 text-sm rounded-md bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
            />
          </Field>
        </div>

        <div className="mt-4">
          <Field
            label="Notification email"
            hint={
              <span>
                Receives an email on every status change and SSL expiry alert.
                Requires <code className="px-1 py-0.5 rounded text-xs bg-neutral-medium font-mono">SMTP_HOST</code>,{" "}
                <code className="px-1 py-0.5 rounded text-xs bg-neutral-medium font-mono">SMTP_PORT</code>,{" "}
                <code className="px-1 py-0.5 rounded text-xs bg-neutral-medium font-mono">SMTP_USER</code> and{" "}
                <code className="px-1 py-0.5 rounded text-xs bg-neutral-medium font-mono">SMTP_PASS</code> env vars.
              </span>
            }
          >
            <input
              type="email"
              value={form.notify_email}
              onChange={(e) => set("notify_email", e.target.value)}
              placeholder="ops@example.com"
              className="w-full p-2 text-sm rounded-md bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
            />
          </Field>
        </div>

        <div className="mt-4 space-y-3">
          <Toggle
            label="Alert on DOWN"
            description="Notify when a service goes DOWN"
            checked={form.notify_down}
            onChange={(v) => set("notify_down", v)}
          />
          <Toggle
            label="Alert on DEGRADED"
            description="Notify when a service becomes DEGRADED"
            checked={form.notify_degraded}
            onChange={(v) => set("notify_degraded", v)}
          />
          <Toggle
            label="Alert on recovery"
            description="Notify when a service returns to UP"
            checked={form.notify_recovery}
            onChange={(v) => set("notify_recovery", v)}
          />
          <Toggle
            label="Weekly email report"
            description="Every Monday: 7-day summary with uptime %, incidents, and SLA violations sent to the notification email"
            checked={form.weekly_report_enabled}
            onChange={(v) => set("weekly_report_enabled", v)}
          />
          <Toggle
            label="Screenshot on failure"
            description="Capture a Playwright screenshot when an HTTP service goes DOWN. Requires playwright + chromium in the API container."
            checked={form.screenshot_on_failure}
            onChange={(v) => set("screenshot_on_failure", v)}
          />
        </div>

        <SectionFooter saveState={notifSave} onSave={() => saveAll(setNotifSave)} />
      </Section>

      {/* ── Danger Zone ── */}
      <div className="bg-surface border border-error/25 rounded-xl p-6">
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-red-600">Danger zone</h2>
          <p className="text-xs text-secondary-light mt-1">
            These actions cannot be undone
          </p>
        </div>

        <div className="flex items-center justify-between py-3 border-t border-neutral-medium">
          <div>
            <p className="text-sm font-medium text-secondary">Clear check history</p>
            <p className="text-xs text-secondary-light">
              Deletes all recorded checks and events
            </p>
          </div>
          <button
            onClick={() => setShowClearConfirm(true)}
            className="px-4 py-2 text-sm rounded-md bg-red-50 text-red-600 hover:bg-red-100 transition-colors"
          >
            Clear history
          </button>
        </div>
      </div>

      {/* ── Clear Overrides Confirm ── */}
      {showClearOverridesConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setShowClearOverridesConfirm(false)}
          />
          <div className="relative w-full max-w-sm bg-surface border border-neutral-medium rounded-xl shadow-xl p-6 space-y-4">
            <h3 className="text-base font-semibold text-secondary">Apply global settings to all services?</h3>
            <p className="text-sm text-secondary-light">
              This will remove per-service timing overrides (check interval, timeout, retries, latency thresholds)
              from all services, so they use the global defaults going forward.
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setShowClearOverridesConfirm(false)}
                className="px-4 py-2 text-sm rounded-md bg-neutral-light text-secondary hover:bg-neutral-medium transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={clearOverrides}
                disabled={clearingOverrides}
                className="px-4 py-2 text-sm rounded-md bg-primary text-white hover:bg-primary-dark disabled:opacity-50 transition-colors"
              >
                {clearingOverrides ? "Applying..." : "Apply to all"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Confirm Dialog ── */}
      {showClearConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setShowClearConfirm(false)}
          />
          <div className="relative w-full max-w-sm bg-surface border border-neutral-medium rounded-xl shadow-xl p-6 space-y-4">
            <h3 className="text-base font-semibold text-secondary">Clear all history?</h3>
            <p className="text-sm text-secondary-light">
              All check records and events will be permanently deleted.
              This action cannot be undone.
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setShowClearConfirm(false)}
                className="px-4 py-2 text-sm rounded-md bg-neutral-light text-secondary hover:bg-neutral-medium transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={clearHistory}
                disabled={clearing}
                className="px-4 py-2 text-sm rounded-md bg-red-600 text-white hover:bg-red-700 disabled:opacity-50 transition-colors"
              >
                {clearing ? "Clearing..." : "Yes, clear"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ================= SUB-COMPONENTS ================= */

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-surface border border-neutral-medium rounded-xl p-6">
      <div className="mb-5">
        <h2 className="text-sm font-semibold text-secondary">{title}</h2>
        <p className="text-xs text-secondary-light mt-0.5">{description}</p>
      </div>
      {children}
    </div>
  );
}

function Field({
  label,
  unit,
  hint,
  children,
}: {
  label: string;
  unit?: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="flex items-baseline gap-1 mb-1">
        <label className="text-xs font-medium text-secondary">{label}</label>
        {unit && <span className="text-xs text-secondary-light">({unit})</span>}
      </div>
      {children}
      {hint && <p className="mt-1 text-xs text-secondary-light">{hint}</p>}
    </div>
  );
}

function NumberInput({
  value,
  min,
  max,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  const [raw, setRaw] = useState(String(value));

  useEffect(() => {
    setRaw(String(value));
  }, [value]);

  return (
    <input
      type="number"
      value={raw}
      min={min}
      max={max}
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
      className="w-full p-2 text-sm rounded-md bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
    />
  );
}

function Toggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between">
      <div>
        <p className="text-sm text-secondary">{label}</p>
        <p className="text-xs text-secondary-light">{description}</p>
      </div>
      <button
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative w-11 h-6 rounded-full transition-colors ${
          checked ? "bg-primary" : "bg-neutral-medium"
        }`}
      >
        <span
          className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full shadow transition-transform ${
            checked ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </button>
    </div>
  );
}

function SectionFooter({
  saveState,
  onSave,
}: {
  saveState: SaveState;
  onSave: () => void;
}) {
  const labels: Record<SaveState, string> = {
    idle: "Save",
    saving: "Saving...",
    saved: "Saved!",
    error: "Error — try again",
  };

  const styles: Record<SaveState, string> = {
    idle: "bg-primary text-white hover:bg-primary-dark",
    saving: "bg-primary/60 text-white cursor-not-allowed",
    saved: "bg-green-600 text-white",
    error: "bg-red-600 text-white",
  };

  return (
    <div className="mt-6 flex justify-end border-t border-neutral-medium pt-4">
      <button
        onClick={onSave}
        disabled={saveState === "saving"}
        className={`px-4 py-2 text-sm rounded-md transition-colors ${styles[saveState]}`}
      >
        {labels[saveState]}
      </button>
    </div>
  );
}
