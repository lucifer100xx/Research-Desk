export function Prose({ title, updated, children }: { title: string; updated?: string; children: React.ReactNode }) {
  return (
    <article className="mx-auto max-w-2xl px-5 py-16">
      <h1 className="text-[36px] font-semibold">{title}</h1>
      {updated ? <p className="mt-1 text-[13px] text-muted">Last updated {updated}</p> : null}
      <div className="mt-8 space-y-4 text-[15px] leading-relaxed text-ink/90 [&_h2]:mt-8 [&_h2]:text-[20px] [&_h2]:font-semibold [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
        {children}
      </div>
    </article>
  );
}
