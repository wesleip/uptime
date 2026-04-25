import { useEffect, useState } from "react";

interface User {
  id?: number;
  username: string;
  email: string;
  password?: string;
  area: string;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSave: (user: User, isEdit: boolean) => void;
  user?: User | null;
}

export default function UserModal({
  isOpen,
  onClose,
  onSave,
  user,
}: Props) {
  const isEdit = !!user;

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [area, setArea] = useState("");

  useEffect(() => {
    if (user) {
      setUsername(user.username);
      setEmail(user.email);
      setArea(user.area);
      setPassword("");
    } else {
      setUsername("");
      setEmail("");
      setPassword("");
      setArea("");
    }
  }, [user]);

  if (!isOpen) return null;

  function handleSubmit() {
    // 🔴 validação forte (evita 422)
    if (!username || !email || !area || (!isEdit && !password)) {
      alert("Preencha todos os campos");
      return;
    }

    const payload = {
      username,
      email,
      password,
      area,
    };

    if (isEdit && user?.id) {
      onSave({ ...payload, id: user.id }, true);
    } else {
      onSave(payload, false);
    }

    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* overlay */}
      <div
        className="absolute inset-0 bg-black/50"
        onClick={onClose}
      />

      {/* modal */}
      <div className="relative w-full max-w-md bg-surface border border-neutral-medium rounded-xl shadow-xl p-6">
        <h2 className="text-lg font-semibold text-secondary mb-4">
          {isEdit ? "Edit User" : "Create User"}
        </h2>

        <div className="space-y-3">
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Full name"
            className="w-full p-2 text-sm rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
          />

          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
            className="w-full p-2 text-sm rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
          />

          {!isEdit && (
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              className="w-full p-2 text-sm rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
            />
          )}

          <input
            value={area}
            onChange={(e) => setArea(e.target.value)}
            placeholder="Area"
            className="w-full p-2 text-sm rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
          />
        </div>

        {/* actions */}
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