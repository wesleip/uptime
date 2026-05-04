import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import api from "../../services/api";

interface StatusPage {
  id: number;
  slug: string;
  title: string;
  description: string;
  service_ids: number[];
}

interface Service {
  id: number;
  name: string;
}

interface PageForm {
  slug: string;
  title: string;
  description: string;
  service_ids: number[];
}

const emptyForm = (): PageForm => ({
  slug: "",
  title: "",
  description: "",
  service_ids: [],
});

export default function StatusPages() {
  const [pages, setPages] = useState<StatusPage[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<StatusPage | null>(null);
  const [form, setForm] = useState<PageForm>(emptyForm());
  const [saving, setSaving] = useState(false);

  async function load() {
    const [pagesRes, servicesRes] = await Promise.all([
      api.get("/api/v1/services/status-pages"),
      api.get("/api/v1/services/"),
    ]);
    setPages(pagesRes.data.pages || []);
    setServices(servicesRes.data.services || []);
  }

  useEffect(() => { load(); }, []);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm());
    setShowForm(true);
  }

  function openEdit(page: StatusPage) {
    setEditing(page);
    setForm({
      slug: page.slug,
      title: page.title,
      description: page.description,
      service_ids: page.service_ids,
    });
    setShowForm(true);
  }

  function cancel() {
    setShowForm(false);
    setEditing(null);
    setForm(emptyForm());
  }

  async function handleSave() {
    if (!form.slug.trim() || !form.title.trim()) {
      toast.error("Slug and title are required.");
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/api/v1/services/status-pages/${editing.id}`, form);
        toast.success("Status page updated.");
      } else {
        await api.post("/api/v1/services/status-pages", form);
        toast.success("Status page created.");
      }
      cancel();
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail ?? "Failed to save.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(page: StatusPage) {
    if (!confirm(`Delete status page "${page.title}"?`)) return;
    try {
      await api.delete(`/api/v1/services/status-pages/${page.id}`);
      toast.success("Deleted.");
      load();
    } catch {
      toast.error("Failed to delete.");
    }
  }

  function toggleService(serviceId: number) {
    setForm((prev) => ({
      ...prev,
      service_ids: prev.service_ids.includes(serviceId)
        ? prev.service_ids.filter((id) => id !== serviceId)
        : [...prev.service_ids, serviceId],
    }));
  }

  const publicBaseUrl = window.location.origin;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-secondary">Status Pages</h1>
          <p className="text-sm text-secondary-light">
            Public status pages for your services
          </p>
        </div>
        {!showForm && (
          <button
            onClick={openCreate}
            className="px-4 py-2 text-sm rounded-lg bg-primary text-white hover:bg-primary-dark transition-colors"
          >
            + New page
          </button>
        )}
      </div>

      {showForm && (
        <div className="bg-surface border border-neutral-medium rounded-xl p-6 space-y-4">
          <h2 className="text-sm font-semibold text-secondary">
            {editing ? "Edit status page" : "Create status page"}
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-secondary-light mb-1 block">Slug</label>
              <input
                value={form.slug}
                onChange={(e) => setForm((p) => ({ ...p, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") }))}
                placeholder="my-company"
                className="w-full p-2 text-sm rounded-md bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
              />
              {form.slug && (
                <p className="mt-1 text-xs text-secondary-light font-mono">
                  {publicBaseUrl}/status/{form.slug}
                </p>
              )}
            </div>
            <div>
              <label className="text-xs text-secondary-light mb-1 block">Title</label>
              <input
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="My Company Status"
                className="w-full p-2 text-sm rounded-md bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
              />
            </div>
          </div>

          <div>
            <label className="text-xs text-secondary-light mb-1 block">Description (optional)</label>
            <input
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Real-time status of our services"
              className="w-full p-2 text-sm rounded-md bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
            />
          </div>

          <div>
            <label className="text-xs text-secondary-light mb-2 block">Services to display</label>
            {services.length === 0 ? (
              <p className="text-xs text-secondary-light">No services available.</p>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                {services.map((svc) => {
                  const selected = form.service_ids.includes(svc.id);
                  return (
                    <button
                      key={svc.id}
                      type="button"
                      onClick={() => toggleService(svc.id)}
                      className={`p-2 rounded-lg border text-left text-sm transition-colors ${
                        selected
                          ? "border-primary bg-primary/5 text-primary"
                          : "border-neutral-medium text-secondary-light hover:bg-neutral-light"
                      }`}
                    >
                      {svc.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex gap-2 justify-end pt-2 border-t border-neutral-medium">
            <button
              onClick={cancel}
              className="px-4 py-2 text-sm rounded-md bg-neutral-light text-secondary hover:bg-neutral-medium transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-4 py-2 text-sm rounded-md bg-primary text-white hover:bg-primary-dark disabled:opacity-60 transition-colors"
            >
              {saving ? "Saving..." : editing ? "Save changes" : "Create"}
            </button>
          </div>
        </div>
      )}

      {pages.length === 0 && !showForm ? (
        <div className="bg-surface border border-neutral-medium rounded-xl p-8 text-center">
          <p className="text-secondary-light text-sm">No status pages yet.</p>
          <button
            onClick={openCreate}
            className="mt-3 text-sm text-primary hover:underline"
          >
            Create your first one
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {pages.map((page) => (
            <div
              key={page.id}
              className="bg-surface border border-neutral-medium rounded-xl p-5 flex items-start justify-between gap-4"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-sm font-semibold text-secondary">{page.title}</p>
                  <span className="text-xs text-secondary-light font-mono bg-neutral-light px-1.5 py-0.5 rounded">
                    /{page.slug}
                  </span>
                </div>
                {page.description && (
                  <p className="text-xs text-secondary-light mt-1">{page.description}</p>
                )}
                <p className="text-xs text-secondary-light mt-1">
                  {(() => {
                    const existingIds = new Set(services.map((s) => s.id));
                    const count = page.service_ids.filter((id) => existingIds.has(id)).length;
                    return `${count} service${count !== 1 ? "s" : ""}`;
                  })()}
                </p>
                <a
                  href={`/status/${page.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-primary hover:underline mt-1 inline-block"
                >
                  View public page →
                </a>
              </div>
              <div className="flex gap-2 flex-shrink-0">
                <button
                  onClick={() => openEdit(page)}
                  className="px-3 py-1.5 text-xs rounded-md bg-neutral-light border border-neutral-medium text-secondary hover:bg-neutral-medium transition-colors"
                >
                  Edit
                </button>
                <button
                  onClick={() => handleDelete(page)}
                  className="px-3 py-1.5 text-xs rounded-md bg-error/10 text-error hover:bg-error/20 transition-colors"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
