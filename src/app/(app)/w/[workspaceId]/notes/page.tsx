import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Lock, NotebookPen, Pin, Plus, Search } from "lucide-react";
import { getWorkspaceContext, isUuid } from "@/server/session";
import { getFolders, getPeopleMap } from "@/server/queries";
import { canParticipate } from "@/lib/permissions";
import { displayName, timeAgo, cn } from "@/lib/utils";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { NotebookIllustration } from "@/components/illustrations";

export const metadata: Metadata = { title: "Research Notes" };

const SCOPES = [
  { value: "all", label: "All notes" },
  { value: "mine", label: "Mine" },
  { value: "private", label: "Private" },
  { value: "linked", label: "About a resource" },
  { value: "trash", label: "Trash" },
];

export default async function NotesPage({ params, searchParams }: { params: Promise<{ workspaceId: string }>; searchParams: Promise<{ scope?: string; folder?: string; q?: string }> }) {
  const { workspaceId } = await params;
  const sp = await searchParams;
  const { supabase, user, role, workspace } = await getWorkspaceContext(workspaceId);
  const scope = SCOPES.some((s) => s.value === sp.scope) ? sp.scope! : "all";
  const q = (sp.q ?? "").trim().slice(0, 100);

  let query = supabase
    .from("notes")
    .select("id, title, content_text, visibility, author_id, last_edited_by, is_pinned, updated_at, folder_id, resource:resources(id, title)")
    .eq("workspace_id", workspaceId)
    .order("is_pinned", { ascending: false })
    .order("updated_at", { ascending: false })
    .limit(200);
  query = scope === "trash" ? query.not("deleted_at", "is", null) : query.is("deleted_at", null);
  if (scope === "mine") query = query.eq("author_id", user.id);
  if (scope === "private") query = query.eq("visibility", "private");
  if (scope === "linked") query = query.not("resource_id", "is", null);
  if (isUuid(sp.folder)) query = query.eq("folder_id", sp.folder);
  if (q.length >= 2) query = query.textSearch("search", q.split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}]/gu, "")).filter(Boolean).map((w) => `${w}:*`).join(" & "), { config: "simple" });

  const [{ data: notes }, folders, people] = await Promise.all([query, getFolders(workspaceId, "notes"), getPeopleMap(workspaceId)]);
  const writable = canParticipate(role) && !workspace.archived_at;
  const base = `/w/${workspaceId}`;
  const link = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams();
    const merged = { scope: scope === "all" ? null : scope, folder: sp.folder ?? null, q: q || null, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) next.set(k, v);
    return `${base}/notes${next.size ? `?${next}` : ""}`;
  };

  return (
    <div>
      <PageHeader
        title="Research Notes"
        description="Working notes, summaries and drafts. Private notes stay private until you share them."
        actions={writable ? <Button asChild><Link href={`${base}/notes/new${isUuid(sp.folder) ? `?folder=${sp.folder}` : ""}`}><Plus /> New note</Link></Button> : null}
      />
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <nav className="scrollbar-thin -mx-1 flex gap-1 overflow-x-auto px-1" aria-label="Note filters">
          {SCOPES.map((s) => (
            <Link key={s.value} href={link({ scope: s.value === "all" ? null : s.value })} aria-current={scope === s.value ? "page" : undefined}
              className={cn("whitespace-nowrap rounded-md px-3 py-1.5 text-[13px]", scope === s.value ? "bg-card font-medium text-heading shadow-sm ring-1 ring-line" : "text-muted hover:text-ink")}>
              {s.label}
            </Link>
          ))}
        </nav>
        <form className="flex gap-2" action={`${base}/notes`}>
          {scope !== "all" ? <input type="hidden" name="scope" value={scope} /> : null}
          {folders.length ? (
            <select name="folder" defaultValue={sp.folder ?? ""} aria-label="Folder" className="rounded-lg border border-line bg-card px-2.5 text-[13.5px]">
              <option value="">All folders</option>
              {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          ) : null}
          <label className="relative flex-1 lg:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input name="q" defaultValue={q} placeholder="Search notes" aria-label="Search notes" className="h-10 w-full rounded-lg border border-line bg-card pl-9 pr-3 text-[14px] focus:border-primary focus:outline-none" />
          </label>
          <Button type="submit" variant="secondary">Search</Button>
        </form>
      </div>

      {!notes?.length ? (
        scope === "all" && !q && !sp.folder ? (
          <EmptyState
            icon={<NotebookIllustration className="h-24 w-auto" />}
            title="Your research notebook is empty"
            description="Capture ideas, summarize papers and draft sections. Notes can be linked to resources and cited as evidence in findings."
            action={writable ? <Button asChild><Link href={`${base}/notes/new`}><NotebookPen /> Write the first note</Link></Button> : null}
          />
        ) : (
          <p className="py-10 text-center text-[13.5px] text-muted">No notes match.</p>
        )
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {notes.map((n) => {
            const editor = n.last_edited_by ? people.get(n.last_edited_by) : undefined;
            return (
              <li key={n.id} className="min-w-0">
                <Link href={`${base}/notes/${n.id}`} className="flex h-full flex-col rounded-xl border border-line bg-card p-4 shadow-soft hover:border-line-strong">
                  <div className="flex items-start gap-2">
                    <h2 className="line-clamp-2 flex-1 font-serif text-[16.5px] font-semibold text-heading">{n.title}</h2>
                    {n.is_pinned ? <Pin className="size-3.5 shrink-0 text-primary" aria-label="Pinned" /> : null}
                    {n.visibility === "private" ? <Lock className="size-3.5 shrink-0 text-muted" aria-label="Private" /> : null}
                  </div>
                  <p className="mt-1.5 line-clamp-3 flex-1 text-[13.5px] leading-relaxed text-ink/80">{n.content_text || <span className="text-muted">Empty note</span>}</p>
                  {n.resource ? (
                    <p className="mt-2 flex items-center gap-1.5 truncate text-[12px] text-muted"><BookOpen className="size-3.5 shrink-0" /> <span className="truncate">{n.resource.title}</span></p>
                  ) : null}
                  <div className="mt-3 flex items-center gap-2 text-[12px] text-muted">
                    <Avatar id={n.last_edited_by} name={displayName(editor)} size={20} />
                    <span className="truncate">{displayName(editor)} · {timeAgo(n.updated_at)}</span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
