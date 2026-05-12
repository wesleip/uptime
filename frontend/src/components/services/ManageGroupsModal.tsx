import { useEffect, useState } from "react";
import { IconTrash, IconEdit, IconPlus, IconX, IconCheck } from "@tabler/icons-react";
import toast from "react-hot-toast";
import api from "../../services/api";

export interface ServiceGroup {
  id: number;
  name: string;
  description?: string | null;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onGroupsChanged: () => void;
}

export default function ManageGroupsModal({ isOpen, onClose, onGroupsChanged }: Props) {
  const [groups, setGroups] = useState<ServiceGroup[]>([]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);

  const [formName, setFormName] = useState("");
  const [formDesc, setFormDesc] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState<number | null>(null);

  async function fetchGroups() {
    try {
      const res = await api.get("/api/v1/groups/");
      setGroups(res.data);
    } catch {
      toast.error("Failed to load groups");
    }
  }

  useEffect(() => {
    if (isOpen) fetchGroups();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  function startCreate() {
    setEditingId(null);
    setFormName("");
    setFormDesc("");
    setCreating(true);
  }

  function startEdit(g: ServiceGroup) {
    setCreating(false);
    setEditingId(g.id);
    setFormName(g.name);
    setFormDesc(g.description ?? "");
  }

  function cancelForm() {
    setCreating(false);
    setEditingId(null);
  }

  async function saveCreate() {
    if (!formName.trim()) return;
    try {
      await api.post("/api/v1/groups/", { name: formName.trim(), description: formDesc.trim() || null });
      toast.success("Group created");
      setCreating(false);
      await fetchGroups();
      onGroupsChanged();
    } catch {
      toast.error("Failed to create group");
    }
  }

  async function saveEdit() {
    if (!formName.trim() || editingId === null) return;
    try {
      await api.put(`/api/v1/groups/${editingId}`, { name: formName.trim(), description: formDesc.trim() || null });
      toast.success("Group updated");
      setEditingId(null);
      await fetchGroups();
      onGroupsChanged();
    } catch {
      toast.error("Failed to update group");
    }
  }

  async function handleDelete(id: number) {
    try {
      await api.delete(`/api/v1/groups/${id}`);
      toast.success("Group deleted");
      setDeleteConfirm(null);
      await fetchGroups();
      onGroupsChanged();
    } catch {
      toast.error("Failed to delete group");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative w-full max-w-md bg-surface border border-neutral-medium rounded-xl shadow-xl p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-secondary">Manage Groups</h2>
          <button onClick={onClose} className="p-1.5 rounded-lg text-secondary-light hover:text-secondary hover:bg-neutral-light transition-colors">
            <IconX size={16} />
          </button>
        </div>

        <div className="space-y-2 mb-4">
          {groups.length === 0 && !creating && (
            <p className="text-sm text-secondary-light text-center py-4">No groups yet.</p>
          )}
          {groups.map((g) => (
            <div key={g.id}>
              {editingId === g.id ? (
                <GroupForm
                  name={formName} desc={formDesc}
                  onNameChange={setFormName} onDescChange={setFormDesc}
                  onSave={saveEdit} onCancel={cancelForm}
                />
              ) : (
                <div className="flex items-center gap-3 px-3 py-2.5 rounded-lg border border-neutral-medium bg-surface-hover/30">
                  <span className="w-3 h-3 rounded-full flex-shrink-0 bg-white dark:bg-[#EC6608]" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-secondary truncate">{g.name}</p>
                    {g.description && <p className="text-xs text-secondary-light truncate">{g.description}</p>}
                  </div>
                  {deleteConfirm === g.id ? (
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-error">Delete?</span>
                      <button onClick={() => handleDelete(g.id)} className="p-1 rounded text-error hover:bg-error/10 transition-colors">
                        <IconCheck size={13} />
                      </button>
                      <button onClick={() => setDeleteConfirm(null)} className="p-1 rounded text-secondary-light hover:bg-neutral-light transition-colors">
                        <IconX size={13} />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1">
                      <button onClick={() => startEdit(g)} className="p-1.5 rounded text-secondary-light hover:text-secondary hover:bg-neutral-light transition-colors">
                        <IconEdit size={13} />
                      </button>
                      <button onClick={() => setDeleteConfirm(g.id)} className="p-1.5 rounded text-secondary-light hover:text-error hover:bg-error/10 transition-colors">
                        <IconTrash size={13} />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}

          {creating && (
            <GroupForm
              name={formName} desc={formDesc}
              onNameChange={setFormName} onDescChange={setFormDesc}
              onSave={saveCreate} onCancel={cancelForm}
            />
          )}
        </div>

        {!creating && editingId === null && (
          <button
            onClick={startCreate}
            className="w-full flex items-center justify-center gap-2 py-2 text-sm rounded-lg border border-dashed border-neutral-medium text-secondary-light hover:text-secondary hover:border-primary/40 hover:bg-neutral-light transition-colors"
          >
            <IconPlus size={14} /> New group
          </button>
        )}
      </div>
    </div>
  );
}

function GroupForm({
  name, desc,
  onNameChange, onDescChange,
  onSave, onCancel,
}: {
  name: string; desc: string;
  onNameChange: (v: string) => void;
  onDescChange: (v: string) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="p-3 rounded-lg border border-primary/30 bg-primary/5 space-y-2.5">
      <input
        value={name}
        onChange={(e) => onNameChange(e.target.value)}
        placeholder="Group name"
        autoFocus
        className="w-full p-2 text-sm rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
      />
      <input
        value={desc}
        onChange={(e) => onDescChange(e.target.value)}
        placeholder="Description (optional)"
        className="w-full p-2 text-sm rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
      />
      <div className="flex gap-2 pt-1">
        <button
          onClick={onSave}
          disabled={!name.trim()}
          className="flex-1 py-1.5 text-sm rounded-lg bg-primary text-white font-medium hover:bg-primary-dark disabled:opacity-40 transition-colors"
        >
          Save
        </button>
        <button
          onClick={onCancel}
          className="px-4 py-1.5 text-sm rounded-lg border border-neutral-medium text-secondary hover:bg-neutral-light transition-colors"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
