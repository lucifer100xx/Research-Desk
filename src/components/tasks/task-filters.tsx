"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { CalendarDays, Columns3, List } from "lucide-react";
import { cn } from "@/lib/utils";

const SCOPES = [
  { value: "all", label: "All tasks" },
  { value: "mine", label: "My tasks" },
  { value: "overdue", label: "Overdue" },
  { value: "review", label: "Needs approval" },
];
const VIEWS = [
  { value: "board", label: "Board", icon: Columns3 },
  { value: "list", label: "List", icon: List },
  { value: "calendar", label: "Calendar", icon: CalendarDays },
];

export function TaskFilters({ counts }: { counts: Record<string, number> }) {
  const sp = useSearchParams();
  const pathname = usePathname();
  const href = (k: string, v: string, dflt: string) => {
    const next = new URLSearchParams(sp.toString());
    if (v === dflt) next.delete(k);
    else next.set(k, v);
    next.delete("new");
    return `${pathname}${next.size ? `?${next}` : ""}`;
  };
  const scope = sp.get("scope") ?? "all";
  const view = sp.get("view") ?? "board";
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <nav className="scrollbar-thin -mx-1 flex gap-1 overflow-x-auto px-1" aria-label="Task scope">
        {SCOPES.map((s) => (
          <Link
            key={s.value}
            href={href("scope", s.value, "all")}
            aria-current={scope === s.value ? "page" : undefined}
            className={cn("whitespace-nowrap rounded-md px-3 py-1.5 text-[13px]", scope === s.value ? "bg-card font-medium text-heading shadow-sm ring-1 ring-line" : "text-muted hover:text-ink")}
          >
            {s.label}
            {counts[s.value] !== undefined ? <span className="ml-1.5 text-[11.5px] text-muted">{counts[s.value]}</span> : null}
          </Link>
        ))}
      </nav>
      <div className="inline-flex self-start rounded-lg border border-line bg-card p-0.5" role="group" aria-label="View">
        {VIEWS.map(({ value, label, icon: Icon }) => (
          <Link
            key={value}
            href={href("view", value, "board")}
            aria-current={view === value ? "page" : undefined}
            className={cn("flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px]", view === value ? "bg-primary-soft font-medium text-primary" : "text-muted hover:text-ink")}
          >
            <Icon className="size-4" /> {label}
          </Link>
        ))}
      </div>
    </div>
  );
}
