// Instant skeleton shown on navigation while the server renders the page.
// Without this, clicks appear to do nothing until the full response arrives.
export default function WorkspaceLoading() {
  return (
    <div className="animate-pulse space-y-6" aria-busy="true" aria-label="Loading">
      <div className="h-36 rounded-2xl border border-line bg-card" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-24 rounded-[var(--radius-card)] border border-line bg-card" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-64 rounded-2xl border border-line bg-card" />
        <div className="h-64 rounded-2xl border border-line bg-card" />
      </div>
    </div>
  );
}
