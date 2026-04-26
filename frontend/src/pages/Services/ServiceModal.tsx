import { useEffect, useState } from "react";

interface Service {
  id?: number;
  name: string;
  url: string;
  status?: string;
  latency?: number | null;
  lastCheck?: string | null;
  tags?: string[];
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSave: (service: Service, isEdit: boolean) => void;
  service?: Service | null;
}

export default function ServiceModal({ isOpen, onClose, onSave, service }: Props) {
  const isEdit = !!service;

  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (service) {
      setName(service.name);
      setUrl(service.url);
      setTagsInput((service.tags || []).join(", "));
    } else {
      setName("");
      setUrl("");
      setTagsInput("");
    }
    setError("");
  }, [service, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  function handleSubmit() {
    if (!name.trim()) {
      setError("Service name is required.");
      return;
    }
    if (!url.trim()) {
      setError("URL is required.");
      return;
    }
    if (!/^https?:\/\/.+/.test(url.trim())) {
      setError("URL must start with http:// or https://");
      return;
    }

    const tags = tagsInput
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const payload: Service = {
      name: name.trim(),
      url: url.trim(),
      tags,
    };

    if (isEdit && service?.id) {
      onSave({ ...payload, id: service.id }, true);
    } else {
      onSave(payload, false);
    }

    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />

      <div className="relative w-full max-w-md bg-surface border border-neutral-medium rounded-xl shadow-xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-secondary">
            {isEdit ? "Edit Service" : "Create Service"}
          </h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-secondary-light hover:text-secondary hover:bg-neutral-light transition-colors"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-xs text-secondary-light mb-1 block">Service name</label>
            <input
              value={name}
              onChange={(e) => { setName(e.target.value); setError(""); }}
              placeholder="My API"
              className="w-full p-2 text-sm rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
            />
          </div>

          <div>
            <label className="text-xs text-secondary-light mb-1 block">URL</label>
            <input
              type="url"
              value={url}
              onChange={(e) => { setUrl(e.target.value); setError(""); }}
              placeholder="https://api.example.com"
              className="w-full p-2 text-sm rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
            />
          </div>

          <div>
            <label className="text-xs text-secondary-light mb-1 block">
              Tags (comma-separated)
            </label>
            <input
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="api, production, payment"
              className="w-full p-2 text-sm rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
            />
          </div>
        </div>

        {error && (
          <p className="mt-3 text-xs text-error">{error}</p>
        )}

        <div className="flex justify-end gap-2 mt-6">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm rounded-lg bg-neutral-light text-secondary hover:bg-neutral-medium transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            className="px-4 py-2 text-sm rounded-lg bg-primary text-white hover:bg-primary-dark transition-colors"
          >
            {isEdit ? "Save" : "Create"}
          </button>
        </div>
      </div>
    </div>
  );
}
