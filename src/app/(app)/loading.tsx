// Instant skeleton for top-level app pages (dashboard, workspaces, settings…).
export default function AppLoading() {
  return (
    <main className="mx-auto w-full max-w-[1280px] animate-pulse px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-12" aria-busy="true" aria-label="Loading">
      <div className="h-9 w-56 rounded-lg bg-card" />
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-40 rounded-2xl border border-line bg-card" />
        ))}
      </div>
    </main>
  );
}
