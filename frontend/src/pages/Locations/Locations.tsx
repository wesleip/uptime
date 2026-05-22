import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import api from "../../services/api";

interface Location {
  id: number;
  name: string;
  region: string | null;
  last_seen_at: string | null;
}

function formatRelative(iso: string | null): string {
  if (!iso) return "Never";
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export default function Locations() {
  const [locations, setLocations] = useState<Location[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [name, setName] = useState("");
  const [region, setRegion] = useState("");
  const [creating, setCreating] = useState(false);
  const [newToken, setNewToken] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const load = () =>
    api
      .get<Location[]>("/api/v1/locations/")
      .then((r) => setLocations(r.data))
      .catch(() => toast.error("Failed to load locations"))
      .finally(() => setLoading(false));

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setName("");
    setRegion("");
    setNewToken(null);
    setShowModal(true);
  };

  const handleCreate = async () => {
    if (!name.trim()) return;
    setCreating(true);
    try {
      const r = await api.post<{ id: number; name: string; region: string | null; token: string }>(
        "/api/v1/locations/",
        { name: name.trim(), region: region.trim() || null }
      );
      setNewToken(r.data.token);
      await load();
      toast.success("Location created");
    } catch {
      toast.error("Failed to create location");
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await api.delete(`/api/v1/locations/${id}`);
      setLocations((prev) => prev.filter((l) => l.id !== id));
      toast.success("Location removed");
    } catch {
      toast.error("Failed to remove location");
    } finally {
      setDeleteId(null);
    }
  };

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-secondary">Check Locations</h1>
          <p className="text-xs text-secondary-light mt-1">
            Remote agents that perform checks from different network locations. Configure{" "}
            <span className="font-mono">min_locations_down</span> on a service to require multiple
            locations to agree before raising an alert.
          </p>
        </div>
        <button
          onClick={openCreate}
          className="px-4 py-2 text-sm rounded-md bg-primary text-white hover:bg-primary/90 transition-colors"
        >
          New location
        </button>
      </div>

      {loading ? (
        <p className="text-sm text-secondary-light">Loading…</p>
      ) : locations.length === 0 ? (
        <div className="bg-surface border border-neutral-medium rounded-xl p-8 text-center">
          <p className="text-sm text-secondary-light">No locations registered yet.</p>
          <p className="text-xs text-secondary-light mt-1">
            Create a location to get a token, then run the{" "}
            <span className="font-mono">uptime_agent/agent.py</span> worker on a remote host.
          </p>
        </div>
      ) : (
        <div className="bg-surface border border-neutral-medium rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-medium text-xs text-secondary-light uppercase tracking-wide">
                <th className="px-4 py-3 text-left">Name</th>
                <th className="px-4 py-3 text-left">Region</th>
                <th className="px-4 py-3 text-left">Last seen</th>
                <th className="px-4 py-3 text-right"></th>
              </tr>
            </thead>
            <tbody>
              {locations.map((loc) => {
                const isStale =
                  loc.last_seen_at
                    ? Date.now() - new Date(loc.last_seen_at).getTime() > 120_000
                    : true;
                return (
                  <tr key={loc.id} className="border-b border-neutral-medium last:border-0">
                    <td className="px-4 py-3 font-medium text-secondary">{loc.name}</td>
                    <td className="px-4 py-3 text-secondary-light">{loc.region || "—"}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-medium ${
                          isStale ? "text-amber-500" : "text-green-600"
                        }`}
                      >
                        {formatRelative(loc.last_seen_at)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {deleteId === loc.id ? (
                        <span className="inline-flex gap-2">
                          <button
                            onClick={() => handleDelete(loc.id)}
                            className="text-xs text-red-600 hover:underline"
                          >
                            Confirm
                          </button>
                          <button
                            onClick={() => setDeleteId(null)}
                            className="text-xs text-secondary-light hover:underline"
                          >
                            Cancel
                          </button>
                        </span>
                      ) : (
                        <button
                          onClick={() => setDeleteId(loc.id)}
                          className="text-xs text-red-500 hover:underline"
                        >
                          Remove
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Create modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-surface rounded-xl shadow-xl w-full max-w-md p-6 space-y-4">
            <h2 className="text-base font-semibold text-secondary">
              {newToken ? "Location created" : "New check location"}
            </h2>

            {newToken ? (
              <div className="space-y-3">
                <p className="text-sm text-secondary-light">
                  Copy this token now — it will not be shown again.
                </p>
                <div className="bg-neutral-light rounded-md p-3">
                  <code className="text-xs font-mono break-all text-secondary">{newToken}</code>
                </div>
                <p className="text-xs text-secondary-light">
                  Set <span className="font-mono">WORKER_TOKEN={newToken}</span> on the agent host,
                  along with <span className="font-mono">UPTIME_API_URL</span> and{" "}
                  <span className="font-mono">API_KEY</span>.
                </p>
                <div className="flex justify-end">
                  <button
                    onClick={() => setShowModal(false)}
                    className="px-4 py-2 text-sm rounded-md bg-primary text-white hover:bg-primary/90"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-medium text-secondary-light block mb-1">
                    Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="eu-west-1"
                    className="w-full p-2 text-sm rounded-md bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-secondary-light block mb-1">
                    Region (optional)
                  </label>
                  <input
                    type="text"
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    placeholder="Europe — Frankfurt"
                    className="w-full p-2 text-sm rounded-md bg-neutral-light text-secondary placeholder:text-secondary-light focus:outline-none focus:ring-1 focus:ring-primary/40"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    onClick={() => setShowModal(false)}
                    className="px-4 py-2 text-sm rounded-md text-secondary hover:bg-neutral-light"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleCreate}
                    disabled={creating || !name.trim()}
                    className="px-4 py-2 text-sm rounded-md bg-primary text-white hover:bg-primary/90 disabled:opacity-50"
                  >
                    {creating ? "Creating…" : "Create"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
