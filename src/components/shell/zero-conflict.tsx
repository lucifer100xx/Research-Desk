const PRODUCTS = [
  { name: "BusBondhu", href: "https://busbondhu.zerostudio.tech" },
  { name: "TechUnlock", href: "https://techunlock.tech" },
  { name: "BazarDam", href: "https://bazardam.zerostudio.tech" },
  { name: "PC Builder", href: "https://pcbuilder.zerostudio.tech" },
];

export function ZeroConflictMark({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="shrink-0">
      <rect width="32" height="32" rx="7" fill="#111111" />
      <path d="M9 9h14v3.2L14.6 20H23v3H9v-3.2L17.4 12H9z" fill="#ffffff" />
    </svg>
  );
}

export function ZeroConflictProductLink({ className = "" }: { className?: string }) {
  return (
    <a
      href="https://zeroconflict.tech"
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center gap-2 font-medium text-ink hover:underline ${className}`}
    >
      <ZeroConflictMark />
      A Zero Conflict product
    </a>
  );
}

export function ExploreMoreProductsLink({ className = "" }: { className?: string }) {
  return (
    <a
      href="https://zerostudio.tech"
      target="_blank"
      rel="noopener noreferrer"
      className={`font-semibold text-heading hover:underline ${className}`}
    >
      Explore our more products
    </a>
  );
}

export function ZeroConflictFooter() {
  return (
    <div className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-3 px-5 py-5 text-center text-[12.5px] text-muted sm:flex-row sm:justify-between sm:text-left">
        <span className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
          <span>© {new Date().getFullYear()} ResearchDesk</span>
          <span aria-hidden="true">·</span>
          <ZeroConflictProductLink />
        </span>
        <nav aria-label="More Zero Conflict products" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
          <span className="font-semibold text-heading">More from Zero Conflict:</span>
          {PRODUCTS.map((p) => (
            <a key={p.href} href={p.href} target="_blank" rel="noopener noreferrer" className="hover:text-ink hover:underline">
              {p.name}
            </a>
          ))}
          <ExploreMoreProductsLink />
        </nav>
      </div>
    </div>
  );
}
