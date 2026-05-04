import { useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import LogoDark from "../../assets/logo_dark-mode.png";
import LogoLight from "../../assets/logo_light-mode.png";
import api from "../../services/api";
import { useTheme } from "../../contexts/ThemeContext";

export default function Setup() {
  const navigate = useNavigate();
  const { dark } = useTheme();
  const [form, setForm] = useState({ username: "", email: "", password: "", area: "" });
  const [loading, setLoading] = useState(false);

  function set(field: string, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post("/api/v1/auth/setup", { ...form, role: "admin" });
      toast.success("Admin account created! Please sign in.");
      navigate("/");
    } catch (err: any) {
      const msg = err?.response?.data?.detail ?? "Setup failed. Please try again.";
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
          <h1 className="text-2xl mt-2 font-bold text-secondary">Welcome to Uptime</h1>
          <p className="text-secondary-light mt-2 text-sm">
            Create your administrator account to get started.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-secondary mb-1">Name</label>
            <input
              required
              placeholder="Your name"
              value={form.username}
              onChange={(e) => set("username", e.target.value)}
              className="w-full px-4 py-3 rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-2 focus:ring-primary/40 transition"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-secondary mb-1">Email</label>
            <input
              type="email"
              required
              placeholder="admin@company.com"
              value={form.email}
              onChange={(e) => set("email", e.target.value)}
              className="w-full px-4 py-3 rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-2 focus:ring-primary/40 transition"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-secondary mb-1">Password</label>
            <input
              type="password"
              required
              minLength={8}
              placeholder="Min. 8 characters"
              value={form.password}
              onChange={(e) => set("password", e.target.value)}
              className="w-full px-4 py-3 rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-2 focus:ring-primary/40 transition"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-secondary mb-1">Department / Area</label>
            <input
              required
              placeholder="e.g. Engineering"
              value={form.area}
              onChange={(e) => set("area", e.target.value)}
              className="w-full px-4 py-3 rounded-lg bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-2 focus:ring-primary/40 transition"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-lg font-medium text-white bg-primary hover:bg-primary-dark transition duration-200 disabled:opacity-60"
          >
            {loading ? "Creating account..." : "Create admin account"}
          </button>
        </form>
      </div>
    </div>
  );
}
