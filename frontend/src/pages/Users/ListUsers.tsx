import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import UserModal from "./UserModal";
import api from "../../services/api";
import { notify } from "../../utils/notify";

interface User {
  id: number;
  username: string;
  email: string;
  area: string;
  role: string;
  must_change_password: boolean;
  is_active: boolean;
}

function currentUserId(): number | null {
  try {
    return JSON.parse(localStorage.getItem("currentUser") || "null")?.id ?? null;
  } catch { return null; }
}

export default function ListUsers() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const selfId = currentUserId();
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deactivateTarget, setDeactivateTarget] = useState<User | null>(null);
  const [deactivating, setDeactivating] = useState(false);
  const [resetTarget, setResetTarget] = useState<User | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [resetting, setResetting] = useState(false);
  const [togglingRole, setTogglingRole] = useState<number | null>(null);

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
        notify("Usuário atualizado", user.username, "user_updated");
      } else {
        const response = await api.post("/api/v1/users/", user);
        setUsers((prev) => [response.data, ...prev]);
        notify("Usuário criado", "Será solicitado a redefinir a senha no primeiro acesso.", "user_created");
      }
      setIsModalOpen(false);
    } catch (error: any) {
      notify("Erro ao salvar usuário", error?.response?.data?.detail ?? "Tente novamente.", "error");
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/api/v1/users/${deleteTarget.id}`);
      setUsers((prev) => prev.filter((u) => u.id !== deleteTarget.id));
      setDeleteTarget(null);
      toast.success("User deleted.");
    } catch (err: any) {
      toast.error(err?.response?.data?.detail ?? "Failed to delete user.");
    } finally {
      setDeleting(false);
    }
  }

  async function confirmDeactivate() {
    if (!deactivateTarget) return;
    setDeactivating(true);
    try {
      const res = await api.post(`/api/v1/users/${deactivateTarget.id}/deactivate`);
      setUsers((prev) => prev.map((u) => (u.id === deactivateTarget.id ? res.data : u)));
      setDeactivateTarget(null);
      toast.success(`${deactivateTarget.username} deactivated.`);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail ?? "Failed to deactivate user.");
    } finally {
      setDeactivating(false);
    }
  }

  async function reactivateUser(user: User) {
    try {
      const res = await api.post(`/api/v1/users/${user.id}/reactivate`);
      setUsers((prev) => prev.map((u) => (u.id === user.id ? res.data : u)));
      toast.success(`${user.username} reactivated.`);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail ?? "Failed to reactivate user.");
    }
  }

  async function toggleRole(user: User) {
    const newRole = user.role === "admin" ? "user" : "admin";
    setTogglingRole(user.id);
    try {
      const response = await api.put(`/api/v1/users/${user.id}`, {
        username: user.username,
        email: user.email,
        area: user.area,
        role: newRole,
      });
      setUsers((prev) => prev.map((u) => (u.id === user.id ? response.data : u)));
      toast.success(`${user.username} is now ${newRole === "admin" ? "an admin" : "a regular user"}.`);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail ?? "Failed to change role.");
    } finally {
      setTogglingRole(null);
    }
  }

  async function confirmReset() {
    if (!resetTarget) return;
    if (newPassword.length < 8) {
      toast.error("Password must be at least 8 characters.");
      return;
    }
    setResetting(true);
    try {
      await api.put(`/api/v1/users/${resetTarget.id}/password`, { new_password: newPassword });
      setResetTarget(null);
      setNewPassword("");
      toast.success(`Password reset for ${resetTarget.username}. They will be prompted to change it on next login.`);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail ?? "Failed to reset password.");
    } finally {
      setResetting(false);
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
                <th className="text-left px-5 py-3 text-xs font-medium text-secondary-light uppercase tracking-wide">Role</th>
                <th className="text-right px-5 py-3 text-xs font-medium text-secondary-light uppercase tracking-wide">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr
                  key={user.id}
                  className={`border-b border-neutral-medium last:border-0 hover:bg-surface-hover transition-colors ${!user.is_active ? "opacity-50" : ""}`}
                >
                  <td className="px-5 py-3.5 text-secondary-light text-xs">#{user.id}</td>
                  <td className="px-5 py-3.5 text-secondary font-medium">
                    <div className="flex items-center gap-2">
                      {user.username}
                      {!user.is_active && (
                        <span className="px-1.5 py-0.5 text-[10px] rounded bg-neutral-medium text-secondary-light font-medium">
                          inactive
                        </span>
                      )}
                      {user.is_active && user.must_change_password && (
                        <span className="px-1.5 py-0.5 text-[10px] rounded bg-warning/15 text-warning font-medium">
                          must change pw
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-secondary-light">{user.email}</td>
                  <td className="px-5 py-3.5">
                    <span className="px-2 py-0.5 text-xs rounded-full bg-primary/10 text-primary font-medium">
                      {user.area}
                    </span>
                  </td>
                  <td className="px-5 py-3.5">
                    <span className={`px-2 py-0.5 text-xs rounded-full font-medium ${
                      user.role === "admin"
                        ? "bg-purple-500/10 text-purple-500"
                        : "bg-neutral-light text-secondary-light"
                    }`}>
                      {user.role}
                    </span>
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex justify-end gap-2">
                      {user.is_active ? (
                        <>
                          <button
                            onClick={() => openEdit(user)}
                            className="px-3 py-1 text-xs rounded-lg bg-neutral-light text-secondary hover:bg-neutral-medium transition-colors"
                          >
                            Edit
                          </button>
                          {user.id !== selfId && (
                            <button
                              onClick={() => toggleRole(user)}
                              disabled={togglingRole === user.id}
                              title={user.role === "admin" ? "Revoke admin" : "Make admin"}
                              className={`px-3 py-1 text-xs rounded-lg transition-colors disabled:opacity-50 ${
                                user.role === "admin"
                                  ? "bg-purple-500/10 text-purple-500 hover:bg-purple-500/20"
                                  : "bg-neutral-light text-secondary-light hover:bg-neutral-medium"
                              }`}
                            >
                              {togglingRole === user.id ? "..." : user.role === "admin" ? "Revoke admin" : "Make admin"}
                            </button>
                          )}
                          <button
                            onClick={() => { setResetTarget(user); setNewPassword(""); }}
                            className="px-3 py-1 text-xs rounded-lg bg-warning/10 text-warning hover:bg-warning/20 transition-colors"
                          >
                            Reset pw
                          </button>
                          {user.id !== selfId && (
                            <button
                              onClick={() => setDeactivateTarget(user)}
                              className="px-3 py-1 text-xs rounded-lg bg-neutral-light text-secondary-light hover:bg-neutral-medium transition-colors"
                            >
                              Deactivate
                            </button>
                          )}
                          {user.id !== selfId && (
                            <button
                              onClick={() => setDeleteTarget(user)}
                              className="px-3 py-1 text-xs rounded-lg bg-error/10 text-error hover:bg-error/20 transition-colors"
                            >
                              Delete
                            </button>
                          )}
                        </>
                      ) : (
                        <>
                          <button
                            onClick={() => reactivateUser(user)}
                            className="px-3 py-1 text-xs rounded-lg bg-success/10 text-success hover:bg-success/20 transition-colors"
                          >
                            Reactivate
                          </button>
                          <button
                            onClick={() => setDeleteTarget(user)}
                            className="px-3 py-1 text-xs rounded-lg bg-error/10 text-error hover:bg-error/20 transition-colors"
                          >
                            Delete
                          </button>
                        </>
                      )}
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

      {/* RESET PASSWORD DIALOG */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/40" onClick={() => setResetTarget(null)} />
          <div className="relative w-full max-w-sm bg-surface border border-neutral-medium rounded-xl shadow-xl p-6 space-y-4">
            <h3 className="text-base font-semibold text-secondary">Reset password</h3>
            <p className="text-sm text-secondary-light">
              Set a temporary password for{" "}
              <span className="font-medium text-secondary">{resetTarget.username}</span>.
              They will be required to change it on next login.
            </p>
            <input
              type="password"
              autoFocus
              minLength={8}
              placeholder="New password (min. 8 chars)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setResetTarget(null)}
                className="px-4 py-2 text-sm rounded-lg bg-neutral-light text-secondary hover:bg-neutral-medium transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={confirmReset}
                disabled={resetting}
                className="px-4 py-2 text-sm rounded-lg bg-warning text-white hover:bg-yellow-600 disabled:opacity-50 transition-colors"
              >
                {resetting ? "Saving..." : "Reset password"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DEACTIVATE CONFIRMATION */}
      {deactivateTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/40" onClick={() => setDeactivateTarget(null)} />
          <div className="relative w-full max-w-sm bg-surface border border-neutral-medium rounded-xl shadow-xl p-6 space-y-4">
            <h3 className="text-base font-semibold text-secondary">Deactivate user?</h3>
            <p className="text-sm text-secondary-light">
              <span className="font-medium text-secondary">{deactivateTarget.username}</span> will
              no longer be able to log in. Their audit history and created services are preserved.
              You can reactivate them at any time.
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setDeactivateTarget(null)}
                className="px-4 py-2 text-sm rounded-lg bg-neutral-light text-secondary hover:bg-neutral-medium transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={confirmDeactivate}
                disabled={deactivating}
                className="px-4 py-2 text-sm rounded-lg bg-neutral-medium text-secondary hover:bg-neutral-medium/80 disabled:opacity-50 transition-colors"
              >
                {deactivating ? "Deactivating..." : "Deactivate"}
              </button>
            </div>
          </div>
        </div>
      )}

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
