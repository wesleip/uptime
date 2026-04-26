import { useEffect, useState } from "react";
import UserModal from "./UserModal";
import api from "../../services/api";

interface User {
  id: number;
  username: string;
  email: string;
  area: string;
}

export default function ListUsers() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function fetchUsers() {
    try {
      const response = await api.get("/api/v1/users/");
      setUsers(response.data.users);
    } catch (error) {
      console.error("Erro ao buscar usuários:", error);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { fetchUsers(); }, []);

  function openCreate() {
    setSelectedUser(null);
    setIsModalOpen(true);
  }

  function openEdit(user: User) {
    setSelectedUser(user);
    setIsModalOpen(true);
  }

  async function handleSave(user: { id?: number; username: string; email: string; password?: string; area: string }, isEdit: boolean) {
    try {
      if (isEdit && user.id) {
        const response = await api.put(`/api/v1/users/${user.id}`, user);
        setUsers((prev) => prev.map((u) => (u.id === user.id ? response.data : u)));
      } else {
        const response = await api.post("/api/v1/users/", user);
        setUsers((prev) => [response.data, ...prev]);
      }
      setIsModalOpen(false);
    } catch (error) {
      console.error("Erro ao salvar usuário:", error);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/api/v1/users/${deleteTarget.id}`);
      setUsers((prev) => prev.filter((u) => u.id !== deleteTarget.id));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-secondary">Users</h1>
          <p className="text-sm text-secondary-light mt-1">Manage system users and their access areas</p>
        </div>
        <button
          onClick={openCreate}
          className="px-4 py-2 text-sm bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors"
        >
          + New User
        </button>
      </div>

      {/* TABLE */}
      <div className="bg-surface border border-neutral-medium rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-secondary-light text-sm">Loading users...</div>
        ) : users.length === 0 ? (
          <div className="p-8 text-center text-secondary-light text-sm">No users found</div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-medium">
                <th className="text-left px-5 py-3 text-xs font-medium text-secondary-light uppercase tracking-wide">ID</th>
                <th className="text-left px-5 py-3 text-xs font-medium text-secondary-light uppercase tracking-wide">Name</th>
                <th className="text-left px-5 py-3 text-xs font-medium text-secondary-light uppercase tracking-wide">Email</th>
                <th className="text-left px-5 py-3 text-xs font-medium text-secondary-light uppercase tracking-wide">Area</th>
                <th className="text-right px-5 py-3 text-xs font-medium text-secondary-light uppercase tracking-wide">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr
                  key={user.id}
                  className="border-b border-neutral-medium last:border-0 hover:bg-surface-hover transition-colors"
                >
                  <td className="px-5 py-3.5 text-secondary-light text-xs">#{user.id}</td>
                  <td className="px-5 py-3.5 text-secondary font-medium">{user.username}</td>
                  <td className="px-5 py-3.5 text-secondary-light">{user.email}</td>
                  <td className="px-5 py-3.5">
                    <span className="px-2 py-0.5 text-xs rounded-full bg-primary/10 text-primary font-medium">
                      {user.area}
                    </span>
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => openEdit(user)}
                        className="px-3 py-1 text-xs rounded-lg bg-neutral-light text-secondary hover:bg-neutral-medium transition-colors"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => setDeleteTarget(user)}
                        className="px-3 py-1 text-xs rounded-lg bg-error/10 text-error hover:bg-error/20 transition-colors"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* MODAL */}
      <UserModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        user={selectedUser}
        onSave={handleSave}
      />

      {/* DELETE CONFIRMATION */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/40" onClick={() => setDeleteTarget(null)} />
          <div className="relative w-full max-w-sm bg-surface border border-neutral-medium rounded-xl shadow-xl p-6 space-y-4">
            <h3 className="text-base font-semibold text-secondary">Delete user?</h3>
            <p className="text-sm text-secondary-light">
              <span className="font-medium text-secondary">{deleteTarget.username}</span> will be
              permanently removed. This cannot be undone.
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-sm rounded-lg bg-neutral-light text-secondary hover:bg-neutral-medium transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                disabled={deleting}
                className="px-4 py-2 text-sm rounded-lg bg-error text-white hover:bg-red-700 disabled:opacity-50 transition-colors"
              >
                {deleting ? "Deleting..." : "Yes, delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
