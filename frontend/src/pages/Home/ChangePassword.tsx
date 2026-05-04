import { useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import LogoDark from "../../assets/logo_dark-mode.png";
import LogoLight from "../../assets/logo_light-mode.png";
import api from "../../services/api";
import { useTheme } from "../../contexts/ThemeContext";

export default function ChangePassword() {
  const navigate = useNavigate();
  const { dark } = useTheme();
  const [form, setForm] = useState({ current_password: "", new_password: "", confirm: "" });
  const [loading, setLoading] = useState(false);

  function set(field: string, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (form.new_password !== form.confirm) {
      toast.error("Passwords do not match.");
      return;
    }
    if (form.new_password.length < 8) {
      toast.error("Password must be at least 8 characters.");
      return;
    }
    setLoading(true);
    try {
      await api.put("/api/v1/users/me/password", {
        current_password: form.current_password,
        new_password: form.new_password,
      });

      // Update the stored user so must_change_password is cleared
      const stored = localStorage.getItem("currentUser");
      if (stored) {
        const user = JSON.parse(stored);
        user.must_change_password = false;
        localStorage.setItem("currentUser", JSON.stringify(user));
      }

      toast.success("Password changed successfully.");
      navigate("/dashboard");
    } catch (err: any) {
      const msg = err?.response?.data?.detail ?? "Failed to change password.";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-md bg-surface rounded-2xl shadow-lg p-8">
        <div className="mb-8 text-center">
          <img src={dark ? LogoDark : LogoLight} alt="Logo" className="h-16 mx-auto" />
          <h1 className="text-2xl mt-2 font-bold text-secondary">Change your password</h1>
          <p className="text-secondary-light mt-2 text-sm">
            You must set a new password before continuing.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-secondary mb-1">Current password</label>
            <input
              type="password"
              required
              value={form.current_password}
              onChange={(e) => set("current_password", e.target.value)}
              className="w-full px-4 py-3 rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-2 focus:ring-primary/40 transition"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-secondary mb-1">New password</label>
            <input
              type="password"
              required
              minLength={8}
              placeholder="Min. 8 characters"
              value={form.new_password}
              onChange={(e) => set("new_password", e.target.value)}
              className="w-full px-4 py-3 rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-2 focus:ring-primary/40 transition"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-secondary mb-1">Confirm new password</label>
            <input
              type="password"
              required
              value={form.confirm}
              onChange={(e) => set("confirm", e.target.value)}
              className="w-full px-4 py-3 rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-2 focus:ring-primary/40 transition"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-lg font-medium text-white bg-primary hover:bg-primary-dark transition duration-200 disabled:opacity-60"
          >
            {loading ? "Saving..." : "Set new password"}
          </button>
        </form>
      </div>
    </div>
  );
}
