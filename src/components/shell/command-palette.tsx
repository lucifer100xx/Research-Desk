"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Command } from "cmdk";
import { Dialog as D } from "radix-ui";
import {
  BookOpen, Database, FileText, History, Lightbulb, ListChecks, Loader2, MessagesSquare, NotebookPen, Search, UserRound, CornerDownLeft,
} from "lucide-react";
import { cn, splitHighlights } from "@/lib/utils";
import { useI18n } from "@/components/i18n-provider";
import type { Dictionary } from "@/lib/i18n";

export function openCommandPalette() {
  window.dispatchEvent(new Event("rd:open-palette"));
}

type Result = { kind: string; id: string; title: string; snippet: string; parent_id: string | null };

type PaletteKey = keyof Dictionary["palette"];
const KIND: Record<string, { label: PaletteKey; icon: typeof BookOpen }> = {
  resource: { label: "resources", icon: BookOpen },
  dataset: { label: "datasets", icon: Database },
  note: { label: "notes", icon: NotebookPen },
  task: { label: "tasks", icon: ListChecks },
  finding: { label: "findings", icon: Lightbulb },
  discussion: { label: "discussions", icon: MessagesSquare },
  member: { label: "teamMembers", icon: UserRound },
};

const FILTERS: { value: string; label: PaletteKey }[] = [
  { value: "", label: "all" },
  { value: "resource", label: "resources" },
  { value: "note", label: "notes" },
  { value: "task", label: "tasks" },
  { value: "finding", label: "findings" },
  { value: "discussion", label: "discussions" },
  { value: "dataset", label: "datasets" },
  { value: "citation", label: "citations" },
  { value: "member", label: "members" },
];

function hrefFor(w: string, r: Result) {
  switch (r.kind) {
    case "resource":
    case "dataset":
      return `/w/${w}/library/${r.id}`;
    case "note":
      return `/w/${w}/notes/${r.id}`;
    case "task":
      return `/w/${w}/tasks?task=${r.id}`;
    case "finding":
      return `/w/${w}/findings/${r.id}`;
    case "discussion":
      return `/w/${w}/discussions?channel=${r.parent_id}&message=${r.id}`;
    case "member":
      return `/w/${w}/team/${r.id}`;
    default:
      return `/w/${w}`;
  }
}

function Highlighted({ text }: { text: string }) {
  return (
    <>
      {splitHighlights(text).map((p, i) => (p.hit ? <mark key={i} className="hit">{p.text}</mark> : <span key={i}>{p.text}</span>))}
    </>
  );
}

export function CommandPalette({ fallbackWorkspaceId }: { fallbackWorkspaceId: string | null }) {
  const { t } = useI18n();
  const params = useParams<{ workspaceId?: string }>();
  const workspaceId = params.workspaceId ?? fallbackWorkspaceId;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [loading, setLoading] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("rd:open-palette", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("rd:open-palette", onOpen);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- client-only storage
      setRecent(JSON.parse(localStorage.getItem("rd-recent-searches") ?? "[]"));
    } catch {
      setRecent([]);
    }
  }, [open]);

  useEffect(() => {
    if (!workspaceId || query.trim().length < 2) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- clear stale results
      setResults([]);
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const qs = new URLSearchParams({ w: workspaceId, q: query.trim() });
        if (filter) qs.set("type", filter);
        const res = await fetch(`/api/search?${qs}`, { signal: ctrl.signal });
        if (res.ok) setResults((await res.json()).results ?? []);
      } catch {
        // aborted
      } finally {
        setLoading(false);
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query, filter, workspaceId]);

  const grouped = useMemo(() => {
    const g = new Map<string, Result[]>();
    for (const r of results) g.set(r.kind, [...(g.get(r.kind) ?? []), r]);
    return [...g.entries()];
  }, [results]);

  function go(r: Result) {
    if (!workspaceId) return;
    const q = query.trim();
    if (q) {
      const next = [q, ...recent.filter((x) => x !== q)].slice(0, 6);
      localStorage.setItem("rd-recent-searches", JSON.stringify(next));
    }
    setOpen(false);
    router.push(hrefFor(workspaceId, r));
  }

  return (
    <D.Root open={open} onOpenChange={setOpen}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-[#2a1f19]/35" />
        <D.Content className="fixed left-1/2 top-[8vh] z-50 w-[min(94vw,640px)] -translate-x-1/2 overflow-hidden rounded-2xl border border-line bg-card shadow-2xl focus:outline-none">
          <D.Title className="sr-only">Search the workspace</D.Title>
          <D.Description className="sr-only">Search resources, notes, tasks, findings, discussions and members.</D.Description>
          <Command shouldFilter={false} loop label={t.palette.placeholder}>
            <div className="flex items-center gap-2 border-b border-line px-4">
              {loading ? <Loader2 className="size-4 animate-spin text-muted" /> : <Search className="size-4 text-muted" />}
              <Command.Input
                value={query}
                onValueChange={setQuery}
                placeholder={workspaceId ? t.palette.placeholder : t.palette.noWorkspace}
                className="h-12 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-muted"
              />
            </div>
            <div className="scrollbar-thin flex gap-1.5 overflow-x-auto border-b border-line px-3 py-2">
              {FILTERS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => setFilter(f.value)}
                  className={cn(
                    "whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[12px]",
                    filter === f.value ? "border-primary bg-primary text-white" : "border-line text-muted hover:text-ink",
                  )}
                >
                  {t.palette[f.label]}
                </button>
              ))}
            </div>
            <Command.List className="scrollbar-thin max-h-[55vh] overflow-y-auto p-2">
              {query.trim().length < 2 ? (
                recent.length ? (
                  <Command.Group heading={t.palette.recent} className="text-[11.5px] font-semibold uppercase tracking-wide text-muted [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5">
                    {recent.map((r) => (
                      <Command.Item
                        key={r}
                        value={`recent-${r}`}
                        onSelect={() => setQuery(r)}
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-[13.5px] normal-case tracking-normal text-ink data-[selected=true]:bg-card-muted"
                      >
                        <History className="size-4 text-muted" /> {r}
                      </Command.Item>
                    ))}
                  </Command.Group>
                ) : (
                  <p className="px-3 py-8 text-center text-[13px] text-muted">{t.palette.hint}</p>
                )
              ) : (
                <>
                  <Command.Empty className="px-3 py-8 text-center text-[13px] text-muted">
                    {loading ? t.palette.searching : t.palette.nothing}
                  </Command.Empty>
                  {grouped.map(([kind, items]) => {
                    const meta = KIND[kind];
                    const heading = meta ? t.palette[meta.label] : kind;
                    const Icon = meta?.icon ?? FileText;
                    return (
                      <Command.Group key={kind} heading={heading} className="text-[11.5px] font-semibold uppercase tracking-wide text-muted [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5">
                        {items.map((r) => (
                          <Command.Item
                            key={`${r.kind}-${r.id}`}
                            value={`${r.kind}-${r.id}`}
                            onSelect={() => go(r)}
                            className="group flex cursor-pointer items-start gap-2.5 rounded-lg px-2.5 py-2 normal-case tracking-normal data-[selected=true]:bg-card-muted"
                          >
                            <Icon className="mt-0.5 size-4 shrink-0 text-primary" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[13.5px] font-medium text-ink">{r.title}</span>
                              {r.snippet ? (
                                <span className="mt-0.5 line-clamp-2 block text-[12.5px] font-normal text-muted">
                                  <Highlighted text={r.snippet} />
                                </span>
                              ) : null}
                            </span>
                            <CornerDownLeft className="mt-1 size-3.5 text-muted opacity-0 group-data-[selected=true]:opacity-100" />
                          </Command.Item>
                        ))}
                      </Command.Group>
                    );
                  })}
                </>
              )}
            </Command.List>
          </Command>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
