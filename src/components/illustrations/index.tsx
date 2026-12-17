/* Hand-drawn style illustrations in the ResearchDesk palette. Decorative only. */

export function NotebookIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 320 220" className={className} aria-hidden="true" fill="none">
      <ellipse cx="160" cy="200" rx="130" ry="10" fill="#EAD7C7" opacity=".55" />
      {/* loose paper */}
      <g transform="rotate(8 230 100)">
        <rect x="170" y="40" width="110" height="140" rx="4" fill="#FFFCF8" stroke="#E5DCD0" />
        {[62, 76, 90, 104, 118, 132, 146].map((y) => (
          <path key={y} d={`M184 ${y}h${y % 28 === 6 ? 60 : 80}`} stroke="#E5DCD0" strokeWidth="2" strokeLinecap="round" />
        ))}
        <rect x="230" y="30" width="26" height="22" rx="2" fill="#AE7458" opacity=".85" />
        <path d="M236 30v-10a7 7 0 0 1 14 0v10" stroke="#8C7B70" strokeWidth="2" />
      </g>
      {/* notebook */}
      <g transform="rotate(-10 120 120)">
        <rect x="58" y="34" width="132" height="160" rx="8" fill="#8E9A76" />
        <rect x="64" y="34" width="126" height="160" rx="7" fill="#A1AA8E" />
        <rect x="64" y="34" width="14" height="160" fill="#8E9A76" />
        <rect x="96" y="66" width="74" height="86" rx="4" fill="#C9CFB8" opacity=".55" stroke="#F5F0E8" strokeOpacity=".6" />
        <path d="M133 140c0-24 2-44 10-58M133 120c-10-6-16-16-17-28 10 3 16 12 17 28ZM134 104c8-4 14-12 15-22-9 2-14 10-15 22ZM133 128c9-3 15-10 17-19-9 1-15 8-17 19Z" stroke="#F5F0E8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="170" y="44" width="6" height="40" rx="2" fill="#AE7458" />
      </g>
      {/* pen */}
      <g transform="rotate(-38 250 160)">
        <rect x="196" y="154" width="96" height="10" rx="5" fill="#593E31" />
        <rect x="270" y="154" width="22" height="10" rx="3" fill="#C7A97B" />
        <path d="M196 154l-14 5 14 5z" fill="#C7A97B" />
        <path d="M182 159l-4 0" stroke="#3D342E" strokeWidth="2" strokeLinecap="round" />
      </g>
    </svg>
  );
}

export function BooksIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 200" className={className} aria-hidden="true" fill="none">
      <ellipse cx="120" cy="186" rx="100" ry="8" fill="#EAD7C7" opacity=".5" />
      <rect x="40" y="150" width="150" height="30" rx="4" fill="#AE7458" />
      <rect x="40" y="150" width="150" height="6" rx="3" fill="#965C43" opacity=".4" />
      <rect x="52" y="122" width="134" height="28" rx="4" fill="#A1AA8E" />
      <rect x="60" y="96" width="120" height="26" rx="4" fill="#DDDCE5" stroke="#C9C7D6" />
      <path d="M72 109h70" stroke="#FFFCF8" strokeWidth="3" strokeLinecap="round" />
      {/* mug */}
      <rect x="150" y="56" width="40" height="40" rx="6" fill="#FFFCF8" stroke="#D6C8B8" strokeWidth="2" />
      <path d="M190 66c12 0 12 20 0 20" stroke="#D6C8B8" strokeWidth="3" />
      <path d="M160 46c-4-8 4-10 0-18M172 46c-4-8 4-10 0-18" stroke="#D6C8B8" strokeWidth="2" strokeLinecap="round" />
      {/* plant */}
      <path d="M90 96V58" stroke="#8E9A76" strokeWidth="3" strokeLinecap="round" />
      <path d="M90 78c-14-2-22-12-22-24 12 2 20 10 22 24ZM90 70c12-4 18-14 18-26-11 3-17 12-18 26Z" fill="#A1AA8E" />
    </svg>
  );
}

export function LeafSprig({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 80" className={className} aria-hidden="true" fill="none">
      <path d="M20 70C30 50 42 32 62 14" stroke="#A1AA8E" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M30 54c-10-2-16-10-16-19 9 2 15 9 16 19ZM40 40c-9-4-13-12-12-21 8 3 13 11 12 21ZM40 50c9-1 16-7 18-16-9 0-16 6-18 16ZM50 34c8-1 14-7 16-15-8 0-14 6-16 15Z" fill="#A1AA8E" opacity=".85" />
    </svg>
  );
}

export function EmptyShelf({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 80" className={className} aria-hidden="true" fill="none">
      <path d="M10 66h100" stroke="#D6C8B8" strokeWidth="3" strokeLinecap="round" />
      <rect x="24" y="28" width="12" height="38" rx="2" fill="#A1AA8E" />
      <rect x="38" y="20" width="12" height="46" rx="2" fill="#AE7458" />
      <rect x="52" y="34" width="10" height="32" rx="2" fill="#DDDCE5" />
      <rect x="70" y="30" width="12" height="36" rx="2" fill="#EAD7C7" transform="rotate(14 76 48)" />
    </svg>
  );
}
