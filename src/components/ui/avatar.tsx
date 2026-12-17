import { cn, initials } from "@/lib/utils";

const palette = [
  "bg-[#D9A88E] text-white",
  "bg-[#A1AA8E] text-white",
  "bg-[#B9A8C9] text-white",
  "bg-[#C9906F] text-white",
  "bg-[#8FA3A0] text-white",
  "bg-[#C7A97B] text-white",
];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function Avatar({
  name,
  id,
  size = 28,
  className,
}: {
  name?: string | null;
  id?: string | null;
  size?: number;
  className?: string;
}) {
  const color = palette[hash(id ?? name ?? "?") % palette.length];
  return (
    <span
      aria-hidden="true"
      title={name ?? undefined}
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-semibold ring-2 ring-card", color, className)}
      style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.4)) }}
    >
      {initials(name)}
    </span>
  );
}

export function AvatarStack({
  people,
  max = 4,
  size = 24,
}: {
  people: { id: string; name: string | null }[];
  max?: number;
  size?: number;
}) {
  const shown = people.slice(0, max);
  const extra = people.length - shown.length;
  return (
    <div className="flex -space-x-1.5">
      {shown.map((p) => (
        <Avatar key={p.id} id={p.id} name={p.name} size={size} />
      ))}
      {extra > 0 ? (
        <span
          className="inline-flex items-center justify-center rounded-full bg-card-muted text-[10px] font-semibold text-muted ring-2 ring-card"
          style={{ width: size, height: size }}
        >
          +{extra}
        </span>
      ) : null}
    </div>
  );
}
