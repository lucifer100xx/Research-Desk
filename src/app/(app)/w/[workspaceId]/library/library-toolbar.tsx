"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { LayoutGrid, List, FolderTree, Users, Search, SlidersHorizontal, X, Loader2 } from "lucide-react";
import { Popover } from "radix-ui";
import { Pill } from "@/components/ui/badge";
import { Input, Select, Label } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { RESOURCE_TYPES, REVIEW_STATUS } from "@/lib/constants";

const SCOPES = [
  { value: "all", label: "All" },
  { value: "recent", label: "Recently added" },
  { value: "favorites", label: "Starred" },
  { value: "pending", label: "Pending review" },
  { value: "verified", label: "Verified" },
  { value: "archived", label: "Archived" },
  { value: "trash", label: "Trash" },
];

const GROUP_LABELS: [string, string][] = [
  ["", "All"], ["papers", "Papers"], ["datasets", "Datasets"], ["notes", "Notes"], ["links", "Links"], ["media", "Media & other"],
];

const VIEWS = [
  { value: "table", label: "Table", icon: List },
  { value: "cards", label: "Cards", icon: LayoutGrid },
  { value: "folders", label: "By folder", icon: FolderTree },
  { value: "members", label: "By member", icon: Users },
];

export function useQueryState() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  const set = (updates: Record<string, string | null>, resetPage = true) => {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (resetPage) next.delete("page");
    start(() => router.replace(`${pathname}?${next.toString()}`, { scroll: false }));
  };
  return { sp, set, pending };
}

export function LibraryToolbar({
  groupCounts,
  members,
  folders,
  tags,
  questions,
}: {
  groupCounts: Record<string, number>;
  members: { id: string; name: string }[];
  folders: { id: string; name: string; parent_id: string | null }[];
  tags: { id: string; name: string }[];
  questions: { id: string; question: string }[];
}) {
  const { sp, set, pending } = useQueryState();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const scope = sp.get("scope") ?? "all";
  const group = sp.get("group") ?? "";
  const view = sp.get("view") ?? "table";

  useEffect(() => {
    const current = sp.get("q") ?? "";
    if (q === current) return;
    const t = setTimeout(() => set({ q: q.trim() || null }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const advanced = ["status", "by", "folder", "tag", "rq", "type"].filter((k) => sp.get(k));

  return (
    <div className="mb-4 space-y-3">
      <div className="scrollbar-thin -mx-1 flex gap-1 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Library scope">
        {SCOPES.map((s) => (
          <button
            key={s.value}
            role="tab"
            aria-selected={scope === s.value}
            onClick={() => set({ scope: s.value === "all" ? null : s.value })}
            className={cn(
              "whitespace-nowrap rounded-md px-3 py-1.5 text-[13px] transition-colors",
              scope === s.value ? "bg-card font-medium text-heading shadow-soft ring-1 ring-line" : "text-muted hover:text-ink",
            )}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {GROUP_LABELS.map(([value, label]) => (
          <Pill key={value} active={group === value} onClick={() => set({ group: value || null })}>
            {label} <span className={cn("text-[11.5px]", group === value ? "text-white/80" : "text-muted")}>({groupCounts[value || "all"] ?? 0})</span>
          </Pill>
        ))}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          {pending ? <Loader2 className="absolute left-3 top-2.5 size-4 animate-spin text-muted" /> : <Search className="absolute left-3 top-2.5 size-4 text-muted" />}
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by title, author, keyword, DOI…" className="pl-9" aria-label="Search the library" />
        </div>
        <div className="flex items-center gap-2">
          <Popover.Root>
            <Popover.Trigger asChild>
              <Button variant="secondary"><SlidersHorizontal /> Filters{advanced.length ? ` (${advanced.length})` : ""}</Button>
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content align="end" sideOffset={6} className="z-50 w-[min(92vw,340px)] space-y-3 rounded-xl border border-line bg-card p-4 shadow-lg">
                <div>
                  <Label htmlFor="f-status">Review status</Label>
                  <Select id="f-status" value={sp.get("status") ?? ""} onChange={(e) => set({ status: e.target.value || null })}>
                    <option value="">Any status</option>
                    {Object.entries(REVIEW_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="f-type">Resource type</Label>
                  <Select id="f-type" value={sp.get("type") ?? ""} onChange={(e) => set({ type: e.target.value || null })}>
                    <option value="">Any type</option>
                    {RESOURCE_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="f-by">Added by</Label>
                  <Select id="f-by" value={sp.get("by") ?? ""} onChange={(e) => set({ by: e.target.value || null })}>
                    <option value="">Anyone</option>
                    {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="f-folder">Folder</Label>
                  <Select id="f-folder" value={sp.get("folder") ?? ""} onChange={(e) => set({ folder: e.target.value || null })}>
                    <option value="">Any folder</option>
                    {folders.map((f) => <option key={f.id} value={f.id}>{f.parent_id ? "— " : ""}{f.name}</option>)}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="f-tag">Tag</Label>
                  <Select id="f-tag" value={sp.get("tag") ?? ""} onChange={(e) => set({ tag: e.target.value || null })}>
                    <option value="">Any tag</option>
                    {tags.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </Select>
                </div>
                {questions.length ? (
                  <div>
                    <Label htmlFor="f-rq">Research question</Label>
                    <Select id="f-rq" value={sp.get("rq") ?? ""} onChange={(e) => set({ rq: e.target.value || null })}>
                      <option value="">Any question</option>
                      {questions.map((qq, i) => <option key={qq.id} value={qq.id}>RQ{i + 1}: {qq.question.slice(0, 60)}</option>)}
                    </Select>
                  </div>
                ) : null}
                {advanced.length ? (
                  <Button variant="ghost" size="sm" className="w-full" onClick={() => set(Object.fromEntries(advanced.map((k) => [k, null])))}>
                    <X /> Clear filters
                  </Button>
                ) : null}
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
          <Select aria-label="Sort" className="w-36" value={sp.get("sort") ?? ""} onChange={(e) => set({ sort: e.target.value || null })}>
            <option value="">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="updated">Recently updated</option>
            <option value="title">Title A–Z</option>
            <option value="year">Publication year</option>
          </Select>
          <div className="hidden rounded-lg border border-line bg-card p-0.5 sm:flex" role="radiogroup" aria-label="View">
            {VIEWS.map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                role="radio"
                aria-checked={view === value}
                aria-label={label}
                title={label}
                onClick={() => set({ view: value === "table" ? null : value })}
                className={cn("rounded-md p-1.5 text-muted", view === value && "bg-primary-soft text-primary")}
              >
                <Icon className="size-4" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
