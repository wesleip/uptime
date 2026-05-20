import { useRef, useState } from "react";
import { IconUpload, IconX, IconCheck, IconAlertTriangle } from "@tabler/icons-react";
import api from "../../services/api";

interface ParsedRow {
  name: string;
  url: string;
  monitor_type?: string;
  tags?: string[];
  sla_target?: number | null;
  priority?: string;
  tcp_port?: number | null;
  notes?: string | null;
}

interface ImportError {
  row: number;
  name: string;
  error: string;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onImported: () => void;
}

const CSV_TEMPLATE = `name,url,monitor_type,tags,sla_target,priority,tcp_port,notes
My API,https://api.example.com,HTTP,"api,prod",99.9,high,,
DB Server,db.internal,TCP,,,,5432,Primary database`;

const JSON_TEMPLATE = JSON.stringify(
  [
    { name: "My API", url: "https://api.example.com", monitor_type: "HTTP", tags: ["api", "prod"], sla_target: 99.9, priority: "high" },
    { name: "DB Server", url: "db.internal", monitor_type: "TCP", tcp_port: 5432 },
  ],
  null,
  2
);

function parseCsv(text: string): { rows: ParsedRow[]; error: string | null } {
  const lines = text.trim().split("\n").filter((l) => !l.startsWith("#") && l.trim());
  if (lines.length < 2) return { rows: [], error: "CSV must have a header row and at least one data row." };

  const headers = lines[0].split(",").map((h) => h.trim().toLowerCase().replace(/^"|"$/g, ""));
  const nameIdx = headers.indexOf("name");
  const urlIdx = headers.indexOf("url");
  if (nameIdx === -1 || urlIdx === -1) return { rows: [], error: 'CSV must have "name" and "url" columns.' };

  const rows: ParsedRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const get = (field: string) => {
      const idx = headers.indexOf(field);
      return idx >= 0 ? (cols[idx] ?? "").trim() : "";
    };
    const name = get("name");
    const url = get("url");
    if (!name || !url) continue;
    const tagsRaw = get("tags");
    const slaRaw = get("sla_target");
    const tcpRaw = get("tcp_port");
    rows.push({
      name,
      url,
      monitor_type: get("monitor_type") || "HTTP",
      tags: tagsRaw ? tagsRaw.split(",").map((t) => t.trim()).filter(Boolean) : [],
      sla_target: slaRaw ? parseFloat(slaRaw) : null,
      priority: get("priority") || "medium",
      tcp_port: tcpRaw ? parseInt(tcpRaw, 10) : null,
      notes: get("notes") || null,
    });
  }
  return { rows, error: null };
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      result.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  result.push(cur);
  return result;
}

function parseJson(text: string): { rows: ParsedRow[]; error: string | null } {
  try {
    const parsed = JSON.parse(text);
    const arr = Array.isArray(parsed) ? parsed : parsed.services ?? [];
    if (!Array.isArray(arr)) return { rows: [], error: "JSON must be an array of service objects." };
    const rows: ParsedRow[] = arr.map((item: any) => ({
      name: String(item.name ?? ""),
      url: String(item.url ?? ""),
      monitor_type: item.monitor_type ?? "HTTP",
      tags: Array.isArray(item.tags) ? item.tags : [],
      sla_target: item.sla_target != null ? Number(item.sla_target) : null,
      priority: item.priority ?? "medium",
      tcp_port: item.tcp_port != null ? Number(item.tcp_port) : null,
      notes: item.notes ?? null,
    }));
    return { rows, error: null };
  } catch (e: any) {
    return { rows: [], error: `JSON parse error: ${e.message}` };
  }
}

export default function ImportServicesModal({ isOpen, onClose, onImported }: Props) {
  const [tab, setTab] = useState<"file" | "paste">("file");
  const [pasteText, setPasteText] = useState("");
  const [pasteFormat, setPasteFormat] = useState<"json" | "csv">("json");
  const [preview, setPreview] = useState<ParsedRow[] | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<{ created: number; errors: ImportError[] } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  function reset() {
    setPasteText("");
    setPreview(null);
    setParseError(null);
    setResult(null);
    setImporting(false);
  }

  function handleClose() {
    reset();
    onClose();
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      const isJson = file.name.endsWith(".json");
      const { rows, error } = isJson ? parseJson(text) : parseCsv(text);
      setParseError(error);
      setPreview(error ? null : rows);
      setResult(null);
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  function handleParsePaste() {
    const { rows, error } = pasteFormat === "json" ? parseJson(pasteText) : parseCsv(pasteText);
    setParseError(error);
    setPreview(error ? null : rows);
    setResult(null);
  }

  async function handleImport() {
    if (!preview || preview.length === 0) return;
    setImporting(true);
    try {
      const res = await api.post("/api/v1/services/import", { services: preview });
      setResult(res.data);
      setPreview(null);
      if (res.data.created > 0) onImported();
    } catch {
      setParseError("Import failed. Check your permissions and try again.");
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={handleClose} />
      <div className="relative z-10 w-full max-w-2xl bg-surface rounded-2xl shadow-2xl border border-neutral-medium flex flex-col max-h-[90vh]">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-medium flex-shrink-0">
          <h2 className="text-base font-semibold text-secondary">Import Services</h2>
          <button onClick={handleClose} className="text-secondary-light hover:text-secondary transition-colors">
            <IconX size={18} />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 p-6 space-y-5">

          {/* Result */}
          {result && (
            <div className={`rounded-lg p-4 ${result.errors.length === 0 ? "bg-success/10 border border-success/30" : "bg-warning/10 border border-warning/30"}`}>
              <p className="text-sm font-medium text-secondary">
                <IconCheck size={14} className="inline mr-1 text-success" />
                {result.created} service{result.created !== 1 ? "s" : ""} imported successfully
                {result.errors.length > 0 && `, ${result.errors.length} failed`}
              </p>
              {result.errors.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {result.errors.map((e, i) => (
                    <li key={i} className="text-xs text-error">Row {e.row} ({e.name}): {e.error}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Parse error */}
          {parseError && (
            <div className="rounded-lg p-3 bg-error/10 border border-error/30 flex items-start gap-2">
              <IconAlertTriangle size={14} className="text-error mt-0.5 flex-shrink-0" />
              <p className="text-xs text-error">{parseError}</p>
            </div>
          )}

          {!result && (
            <>
              {/* Tabs */}
              <div className="flex gap-1 bg-neutral-light rounded-lg p-1 w-fit">
                {(["file", "paste"] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => { setTab(t); setPreview(null); setParseError(null); }}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${tab === t ? "bg-surface text-secondary shadow-sm" : "text-secondary-light hover:text-secondary"}`}
                  >
                    {t === "file" ? "Upload file" : "Paste text"}
                  </button>
                ))}
              </div>

              {tab === "file" && !preview && (
                <div>
                  <button
                    onClick={() => fileRef.current?.click()}
                    className="w-full border-2 border-dashed border-neutral-medium rounded-xl p-8 flex flex-col items-center gap-3 hover:border-primary/50 hover:bg-primary/5 transition-colors"
                  >
                    <IconUpload size={28} className="text-secondary-light" />
                    <span className="text-sm text-secondary-light">Click to upload a <strong className="text-secondary">.csv</strong> or <strong className="text-secondary">.json</strong> file</span>
                  </button>
                  <input ref={fileRef} type="file" accept=".csv,.json" className="hidden" onChange={handleFile} />
                  <details className="mt-4">
                    <summary className="text-xs text-secondary-light cursor-pointer hover:text-secondary">Show format examples</summary>
                    <div className="mt-3 space-y-3">
                      <div>
                        <p className="text-xs font-medium text-secondary-light mb-1">CSV</p>
                        <pre className="text-xs bg-neutral-light rounded-lg p-3 overflow-x-auto text-secondary whitespace-pre">{CSV_TEMPLATE}</pre>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-secondary-light mb-1">JSON</p>
                        <pre className="text-xs bg-neutral-light rounded-lg p-3 overflow-x-auto text-secondary whitespace-pre">{JSON_TEMPLATE}</pre>
                      </div>
                    </div>
                  </details>
                </div>
              )}

              {tab === "paste" && !preview && (
                <div className="space-y-3">
                  <div className="flex gap-2">
                    {(["json", "csv"] as const).map((f) => (
                      <button
                        key={f}
                        onClick={() => setPasteFormat(f)}
                        className={`px-3 py-1 rounded-md text-xs font-medium border transition-colors ${pasteFormat === f ? "bg-primary text-white border-primary" : "border-neutral-medium text-secondary-light hover:text-secondary"}`}
                      >
                        {f.toUpperCase()}
                      </button>
                    ))}
                  </div>
                  <textarea
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                    placeholder={pasteFormat === "json" ? JSON_TEMPLATE : CSV_TEMPLATE}
                    className="w-full h-40 px-3 py-2 text-xs font-mono rounded-lg bg-neutral-light border border-neutral-medium text-secondary placeholder:text-secondary-light/50 focus:outline-none focus:ring-2 focus:ring-primary/40 resize-none"
                  />
                  <button
                    onClick={handleParsePaste}
                    disabled={!pasteText.trim()}
                    className="px-4 py-2 text-sm bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Preview
                  </button>
                </div>
              )}

              {/* Preview table */}
              {preview && preview.length > 0 && (
                <div>
                  <p className="text-xs text-secondary-light mb-2">{preview.length} service{preview.length !== 1 ? "s" : ""} ready to import</p>
                  <div className="border border-neutral-medium rounded-xl overflow-hidden max-h-60 overflow-y-auto">
                    <table className="w-full text-xs">
                      <thead className="sticky top-0 bg-surface border-b border-neutral-medium">
                        <tr>
                          <th className="text-left px-3 py-2 text-secondary-light font-medium">Name</th>
                          <th className="text-left px-3 py-2 text-secondary-light font-medium">URL</th>
                          <th className="text-left px-3 py-2 text-secondary-light font-medium">Type</th>
                          <th className="text-left px-3 py-2 text-secondary-light font-medium">Priority</th>
                        </tr>
                      </thead>
                      <tbody>
                        {preview.map((row, i) => (
                          <tr key={i} className="border-t border-neutral-medium">
                            <td className="px-3 py-2 text-secondary font-medium truncate max-w-[140px]">{row.name}</td>
                            <td className="px-3 py-2 text-secondary-light truncate max-w-[180px]">{row.url}</td>
                            <td className="px-3 py-2 text-secondary-light">{row.monitor_type ?? "HTTP"}</td>
                            <td className="px-3 py-2 text-secondary-light capitalize">{row.priority ?? "medium"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <button
                    onClick={() => setPreview(null)}
                    className="mt-2 text-xs text-secondary-light hover:text-secondary transition-colors"
                  >
                    ← Change file
                  </button>
                </div>
              )}

              {preview?.length === 0 && (
                <p className="text-sm text-secondary-light text-center py-4">No valid rows found in the file.</p>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-neutral-medium flex justify-end gap-3 flex-shrink-0">
          {result ? (
            <button onClick={handleClose} className="px-4 py-2 text-sm bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors">
              Done
            </button>
          ) : (
            <>
              <button onClick={handleClose} className="px-4 py-2 text-sm rounded-lg border border-neutral-medium text-secondary hover:bg-neutral-light transition-colors">
                Cancel
              </button>
              <button
                onClick={handleImport}
                disabled={!preview || preview.length === 0 || importing}
                className="px-4 py-2 text-sm bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {importing ? "Importing…" : `Import ${preview?.length ?? 0} service${preview?.length !== 1 ? "s" : ""}`}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
