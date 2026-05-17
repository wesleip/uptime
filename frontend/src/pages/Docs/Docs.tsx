const DOCS_URL = import.meta.env.VITE_DOCS_URL ?? "http://localhost:8001";

export default function Docs() {
  return (
    <div className="flex flex-col h-full -m-6">
      <iframe
        src={DOCS_URL}
        title="Documentation"
        className="flex-1 w-full border-0"
        style={{ minHeight: "calc(100vh - 4rem)" }}
      />
    </div>
  );
}
