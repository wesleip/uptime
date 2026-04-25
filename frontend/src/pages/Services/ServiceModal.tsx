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
  }, [service]);

  if (!isOpen) return null;

  function handleSubmit() {
    if (!name.trim() || !url.trim()) {
      alert("Preencha todos os campos");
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
        <h2 className="text-lg font-semibold text-secondary mb-4">
          {isEdit ? "Edit Service" : "Create Service"}
        </h2>

        <div className="space-y-3">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Service name"
            className="w-full p-2 text-sm rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
          />

          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://api.example.com"
            className="w-full p-2 text-sm rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
          />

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

        <div className="flex justify-end gap-2 mt-6">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm rounded-lg bg-neutral-light text-secondary"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            className="px-4 py-2 text-sm rounded-lg bg-primary text-white hover:bg-primary-dark"
          >
            {isEdit ? "Save" : "Create"}
          </button>
        </div>
      </div>
    </div>
  );
}
