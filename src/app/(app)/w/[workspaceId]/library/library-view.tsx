"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Archive, ArchiveRestore, BookOpen, Download, ExternalLink, Folder, FolderInput, MoreHorizontal, Paperclip, Pencil, Pin, PinOff,
  Star, Tag, Trash2, Undo2, ChevronLeft, ChevronRight, FolderPlus,
} from "lucide-react";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { ReviewStatusBadge } from "@/components/ui/status";
import { EmptyState } from "@/components/ui/misc";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import {
  Dropdown, DropdownContent, DropdownItem, DropdownSeparator, DropdownSub, DropdownSubContent, DropdownSubTrigger, DropdownTrigger,
} from "@/components/ui/dropdown";
import { EmptyShelf } from "@/components/illustrations";
import { type ResourceType, type ReviewStatus } from "@/lib/constants";
import { formatAuthors } from "@/lib/normalize";
import { cn, formatShortDate } from "@/lib/utils";
import { useI18n } from "@/components/i18n-provider";
import { fmt, num, plural } from "@/lib/i18n";
import {
  bulkAddTags, createFolder, deleteResourcesForever, moveToFolder, restoreResources, setArchived, toggleBookmark, togglePin, trashResources,
} from "@/server/actions/resources";
import { useQueryState } from "./library-toolbar";

export type LibraryRow = {
  id: string;
  title: string;
  type: ResourceType;
  authors: unknown;
  year: number | null;
  journal: string | null;
  doi: string | null;
  url: string | null;
  review_status: ReviewStatus;
  contributor_id: string | null;
  created_at: string;
  is_pinned: boolean;
  folder_id: string | null;
  relevance: string | null;
  archived_at: string | null;
  deleted_at: string | null;
  tags: { id: string; name: string }[];
  starred: boolean;
  files: number;
  mine: boolean;
};

type Props = {
  workspaceId: string;
  rows: LibraryRow[];
  total: number;
  page: number;
  pageSize: number;
  view: "table" | "cards" | "folders" | "members";
  scope: string;
  people: Record<string, string>;
  folders: { id: string; name: string; parent_id: string | null }[];
  canEdit: boolean;
  canManage: boolean;
  filtered: boolean;
};

export function LibraryView(props: Props) {
  const { workspaceId, rows, total, page, pageSize, view, scope, people, folders, canEdit, canManage, filtered } = props;
  const router = useRouter();
  const { t: dict, locale } = useI18n();
  const t = dict.libraryPage;
  const { set } = useQueryState();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, start] = useTransition();
  const [tagDialog, setTagDialog] = useState(false);
  const [tagInput, setTagInput] = useState("");
  const [folderDialog, setFolderDialog] = useState(false);
  const [folderName, setFolderName] = useState("");
  const base = `/w/${workspaceId}`;
  const ids = [...selected];
  const inTrash = scope === "trash";
  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));

  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, success: string) =>
    start(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.error);
      else toast.success(success);
      setSelected(new Set());
      router.refresh();
    });

  const exportHref = (format: string) => `${base}/library/export?format=${format}&ids=${ids.join(",")}`;

  const grouped = useMemo(() => {
    if (view === "members") {
      const g = new Map<string, LibraryRow[]>();
      rows.forEach((r) => g.set(r.contributor_id ?? "none", [...(g.get(r.contributor_id ?? "none") ?? []), r]));
      return [...g.entries()].map(([k, items]) => ({ key: k, label: k === "none" ? t.formerMembers : people[k] ?? t.member, items }));
    }
    if (view === "folders") {
      const g = new Map<string, LibraryRow[]>();
      rows.forEach((r) => g.set(r.folder_id ?? "none", [...(g.get(r.folder_id ?? "none") ?? []), r]));
      const names = new Map(folders.map((f) => [f.id, f.name]));
      return [...g.entries()]
        .map(([k, items]) => ({ key: k, label: k === "none" ? t.noFolder : names.get(k) ?? t.folder, items }))
        .sort((a, b) => (a.key === "none" ? 1 : b.key === "none" ? -1 : a.label.localeCompare(b.label)));
    }
    return [];
  }, [view, rows, people, folders]);

  if (!rows.length) {
    return (
      <EmptyState
        icon={<EmptyShelf className="w-24" />}
        title={filtered ? t.emptyFiltered : t.empty}
        description={filtered ? t.emptyFilteredHint : t.emptyHint}
        action={!filtered && canEdit ? <Button asChild><Link href={`${base}/library/new`}>{t.addFirst}</Link></Button> : null}
      />
    );
  }

  const rowMenu = (r: LibraryRow) => (
    <Dropdown>
      <DropdownTrigger className="rounded-md p-1 text-muted hover:bg-card-muted hover:text-ink" aria-label={`Actions for ${r.title}`}>
        <MoreHorizontal className="size-4" />
      </DropdownTrigger>
      <DropdownContent>
        <DropdownItem asChild><Link href={`${base}/library/${r.id}`}><BookOpen /> Open</Link></DropdownItem>
        {r.url ? <DropdownItem asChild><a href={r.url} target="_blank" rel="noopener noreferrer"><ExternalLink /> Original source</a></DropdownItem> : null}
        {!inTrash ? (
          <>
            <DropdownItem onSelect={() => run(() => toggleBookmark(workspaceId, r.id, !r.starred), r.starred ? "Removed star" : "Starred")}>
              <Star /> {r.starred ? "Unstar" : "Star"}
            </DropdownItem>
            {canEdit && (r.mine || canManage) ? (
              <>
                <DropdownItem onSelect={() => run(() => togglePin(workspaceId, r.id, !r.is_pinned), r.is_pinned ? "Unpinned" : "Pinned for the team")}>
                  {r.is_pinned ? <PinOff /> : <Pin />} {r.is_pinned ? "Unpin" : "Pin for team"}
                </DropdownItem>
                <DropdownItem asChild><Link href={`${base}/library/${r.id}/edit`}><Pencil /> Edit</Link></DropdownItem>
                <DropdownSub>
                  <DropdownSubTrigger><FolderInput /> Move to folder</DropdownSubTrigger>
                  <DropdownSubContent>
                    <DropdownItem onSelect={() => run(() => moveToFolder(workspaceId, [r.id], null), "Moved")}>No folder</DropdownItem>
                    {folders.map((f) => (
                      <DropdownItem key={f.id} onSelect={() => run(() => moveToFolder(workspaceId, [r.id], f.id), `Moved to ${f.name}`)}>
                        <Folder /> {f.name}
                      </DropdownItem>
                    ))}
                  </DropdownSubContent>
                </DropdownSub>
                <DropdownSeparator />
                <DropdownItem danger onSelect={() => run(() => trashResources(workspaceId, [r.id]), "Moved to trash")}><Trash2 /> Move to trash</DropdownItem>
              </>
            ) : null}
          </>
        ) : canEdit ? (
          <DropdownItem onSelect={() => run(() => restoreResources(workspaceId, [r.id]), "Restored")}><Undo2 /> Restore</DropdownItem>
        ) : null}
      </DropdownContent>
    </Dropdown>
  );

  const titleCell = (r: LibraryRow) => (
    <div className="min-w-0">
      <Link href={`${base}/library/${r.id}`} className="line-clamp-2 font-medium text-ink hover:text-primary">
        {r.is_pinned ? <Pin className="mr-1 inline size-3.5 text-primary" aria-label="Pinned" /> : null}
        {r.starred ? <Star className="mr-1 inline size-3.5 fill-primary/30 text-primary" aria-label="Starred" /> : null}
        {r.title}
      </Link>
      <p className="mt-0.5 truncate text-[12px] text-muted">
        {[formatAuthors(r.authors, 2), r.year, r.journal].filter(Boolean).join(" · ") || (r.relevance ? r.relevance.slice(0, 90) : "")}
      </p>
    </div>
  );

  const contributorCell = (r: LibraryRow) => (
    <span className="flex items-center gap-1.5 text-[13px] text-ink/85">
      <Avatar id={r.contributor_id} name={r.contributor_id ? people[r.contributor_id] : dict.common.formerMember} size={22} />
      <span className="truncate">{r.contributor_id ? (people[r.contributor_id] ?? dict.common.formerMember).split(" ")[0] : dict.common.formerMember}</span>
    </span>
  );

  const cardItem = (r: LibraryRow) => (
    <div className={cn("relative rounded-xl border bg-card p-4 shadow-soft", selected.has(r.id) ? "border-primary" : "border-line")}>
      <div className="flex items-start gap-3">
        {canEdit ? <Checkbox className="mt-1" checked={selected.has(r.id)} onCheckedChange={() => toggle(r.id)} aria-label={`Select ${r.title}`} /> : null}
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            <Badge tone="peach">{dict.resourceType[r.type]}</Badge>
            <ReviewStatusBadge status={r.review_status} />
            {r.files ? <span className="flex items-center gap-0.5 text-[11.5px] text-muted"><Paperclip className="size-3" />{r.files}</span> : null}
          </div>
          {titleCell(r)}
          {r.tags.length ? (
            <div className="mt-2 flex flex-wrap gap-1">
              {r.tags.slice(0, 4).map((t) => <Badge key={t.id} className="text-[11px]"><Tag className="size-2.5" />{t.name}</Badge>)}
            </div>
          ) : null}
          <div className="mt-3 flex items-center justify-between">
            {contributorCell(r)}
            <span className="text-[12px] text-muted">{formatShortDate(r.created_at, locale)}</span>
          </div>
        </div>
        {rowMenu(r)}
      </div>
    </div>
  );

  const table = (items: LibraryRow[]) => (
    <>
      <div className="hidden overflow-hidden rounded-xl border border-line bg-card shadow-soft md:block">
        <table className="w-full text-left text-[13.5px]">
          <thead className="border-b border-line bg-card-muted/50 text-[11px] uppercase tracking-wider text-muted">
            <tr>
              {canEdit ? (
                <th className="w-10 py-2.5 pl-4">
                  <Checkbox
                    checked={items.every((r) => selected.has(r.id)) && items.length > 0}
                    onCheckedChange={(c) => setSelected((s) => { const n = new Set(s); items.forEach((r) => (c ? n.add(r.id) : n.delete(r.id))); return n; })}
                    aria-label={t.selectAll}
                  />
                </th>
              ) : null}
              <th className="py-2.5 pl-4 font-medium">{t.colTitle}</th>
              <th className="py-2.5 font-medium">{t.colType}</th>
              <th className="py-2.5 font-medium">{t.colAddedBy}</th>
              <th className="py-2.5 font-medium">{t.colStatus}</th>
              <th className="py-2.5 font-medium">{t.colDate}</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {items.map((r) => (
              <tr key={r.id} className={cn("hover:bg-card-muted/40", selected.has(r.id) && "bg-primary-soft/40")}>
                {canEdit ? (
                  <td className="py-3 pl-4 align-top"><Checkbox className="mt-0.5" checked={selected.has(r.id)} onCheckedChange={() => toggle(r.id)} aria-label={`Select ${r.title}`} /></td>
                ) : null}
                <td className="max-w-[420px] py-3 pl-4 pr-3 align-top">
                  {titleCell(r)}
                  {r.tags.length ? (
                    <div className="mt-1.5 flex flex-wrap gap-1">{r.tags.slice(0, 3).map((t) => <Badge key={t.id} className="px-1.5 text-[11px]">{t.name}</Badge>)}</div>
                  ) : null}
                </td>
                <td className="py-3 pr-3 align-top">
                  <Badge tone="peach">{dict.resourceType[r.type]}</Badge>
                  {r.files ? <span className="ml-1.5 inline-flex items-center gap-0.5 text-[11.5px] text-muted"><Paperclip className="size-3" />{r.files}</span> : null}
                </td>
                <td className="py-3 pr-3 align-top">{contributorCell(r)}</td>
                <td className="py-3 pr-3 align-top"><ReviewStatusBadge status={r.review_status} /></td>
                <td className="whitespace-nowrap py-3 pr-3 align-top text-[12.5px] text-muted">{formatShortDate(r.created_at, locale)}</td>
                <td className="py-3 pr-3 align-top">{rowMenu(r)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid grid-cols-1 gap-3 md:hidden">{items.map((r) => <div key={r.id} className="min-w-0">{cardItem(r)}</div>)}</div>
    </>
  );


  const pages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-4">
      {selected.size > 0 ? (
        <div className="sticky top-16 z-20 flex flex-wrap items-center gap-2 rounded-xl border border-primary/40 bg-primary-soft px-3 py-2 shadow-soft">
          <span className="mr-2 text-[13px] font-medium text-heading">{fmt(t.selected, { n: selected.size }, locale)}</span>
          {!inTrash ? (
            <>
              <Button size="sm" variant="secondary" onClick={() => setTagDialog(true)} disabled={pending}><Tag /> {t.addTags}</Button>
              <Dropdown>
                <DropdownTrigger asChild><Button size="sm" variant="secondary" disabled={pending}><FolderInput /> Move</Button></DropdownTrigger>
                <DropdownContent align="start">
                  <DropdownItem onSelect={() => run(() => moveToFolder(workspaceId, ids, null), "Moved")}>No folder</DropdownItem>
                  {folders.map((f) => (
                    <DropdownItem key={f.id} onSelect={() => run(() => moveToFolder(workspaceId, ids, f.id), `Moved to ${f.name}`)}><Folder /> {f.name}</DropdownItem>
                  ))}
                  <DropdownSeparator />
                  <DropdownItem onSelect={() => setFolderDialog(true)}><FolderPlus /> New folder…</DropdownItem>
                </DropdownContent>
              </Dropdown>
              <Dropdown>
                <DropdownTrigger asChild><Button size="sm" variant="secondary"><Download /> Export</Button></DropdownTrigger>
                <DropdownContent align="start">
                  <DropdownItem asChild><a href={exportHref("csv")}>CSV spreadsheet</a></DropdownItem>
                  <DropdownItem asChild><a href={exportHref("bibtex")}>BibTeX (.bib)</a></DropdownItem>
                  <DropdownItem asChild><a href={exportHref("ris")}>RIS (.ris)</a></DropdownItem>
                  <DropdownItem asChild><a href={exportHref("json")}>JSON</a></DropdownItem>
                </DropdownContent>
              </Dropdown>
              {scope === "archived" ? (
                <Button size="sm" variant="secondary" onClick={() => run(() => setArchived(workspaceId, ids, false), "Unarchived")} disabled={pending}><ArchiveRestore /> Unarchive</Button>
              ) : (
                <Button size="sm" variant="secondary" onClick={() => run(() => setArchived(workspaceId, ids, true), "Archived")} disabled={pending}><Archive /> Archive</Button>
              )}
              <Button size="sm" variant="danger-ghost" onClick={() => run(() => trashResources(workspaceId, ids), "Moved to trash")} disabled={pending}><Trash2 /> Trash</Button>
            </>
          ) : (
            <>
              <Button size="sm" variant="secondary" onClick={() => run(() => restoreResources(workspaceId, ids), "Restored")} disabled={pending}><Undo2 /> Restore</Button>
              {canManage ? (
                <Button size="sm" variant="danger-ghost" disabled={pending} onClick={() => {
                  if (confirm(`Permanently delete ${ids.length} resource(s) and their files? This can't be undone.`)) run(() => deleteResourcesForever(workspaceId, ids), "Deleted permanently");
                }}><Trash2 /> Delete forever</Button>
              ) : null}
            </>
          )}
          <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setSelected(new Set())}>{t.clear}</Button>
        </div>
      ) : null}

      {view === "table" ? (
        table(rows)
      ) : view === "cards" ? (
        <>
          {canEdit ? (
            <label className="flex items-center gap-2 text-[13px] text-muted">
              <Checkbox checked={allSelected} onCheckedChange={(c) => setSelected(c ? new Set(rows.map((r) => r.id)) : new Set())} /> Select all on this page
            </label>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{rows.map((r) => <div key={r.id} className="min-w-0">{cardItem(r)}</div>)}</div>
        </>
      ) : (
        <div className="space-y-6">
          {grouped.map((g) => (
            <section key={g.key}>
              <h2 className="mb-2 flex items-center gap-2 text-[16px] font-semibold">
                {view === "members" ? <Avatar id={g.key} name={g.label} size={24} /> : <Folder className="size-4 text-primary" />}
                {g.label} <span className="text-[13px] font-normal text-muted">({g.items.length})</span>
                {view === "members" && g.key !== "none" ? (
                  <Link href={`${base}/team/${g.key}`} className="ml-1 text-[12.5px] font-normal text-primary hover:underline">{t.contributions}</Link>
                ) : null}
              </h2>
              {table(g.items)}
            </section>
          ))}
          {view === "folders" && canEdit ? (
            <Button variant="secondary" size="sm" onClick={() => setFolderDialog(true)}><FolderPlus /> {t.newFolder}</Button>
          ) : null}
        </div>
      )}

      {pages > 1 ? (
        <nav className="flex items-center justify-between pt-2 text-[13px] text-muted" aria-label="Pagination">
          <span>
            {fmt(t.range, { from: (page - 1) * pageSize + 1, to: Math.min(page * pageSize, total), total }, locale)}
          </span>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => set({ page: String(page - 1) }, false)}><ChevronLeft /> {t.previous}</Button>
            <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => set({ page: String(page + 1) }, false)}>{t.next} <ChevronRight /></Button>
          </div>
        </nav>
      ) : (
        <p className="text-[12.5px] text-muted">{plural(dict.common.resourcesCount, total, locale)}</p>
      )}

      <Dialog open={tagDialog} onOpenChange={setTagDialog}>
        <DialogContent title="Add tags" description={`Tags are added to ${selected.size} selected resource(s).`}>
          <Input autoFocus placeholder="e.g. engagement, survey, RQ2" value={tagInput} onChange={(e) => setTagInput(e.target.value)} aria-label="Tags, comma separated" />
          <DialogFooter>
            <Button variant="secondary" onClick={() => setTagDialog(false)}>Cancel</Button>
            <Button disabled={pending || !tagInput.trim()} onClick={() => { setTagDialog(false); run(() => bulkAddTags(workspaceId, ids, tagInput.split(",")), "Tags added"); setTagInput(""); }}>Add tags</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={folderDialog} onOpenChange={setFolderDialog}>
        <DialogContent title="New folder">
          <Input autoFocus placeholder="Folder name" value={folderName} onChange={(e) => setFolderName(e.target.value)} aria-label="Folder name" />
          <DialogFooter>
            <Button variant="secondary" onClick={() => setFolderDialog(false)}>Cancel</Button>
            <Button disabled={pending || !folderName.trim()} onClick={() => start(async () => {
              const res = await createFolder(workspaceId, folderName, null);
              if (!res.ok) return void toast.error(res.error);
              if (ids.length) await moveToFolder(workspaceId, ids, res.data.id);
              toast.success("Folder created");
              setFolderDialog(false);
              setFolderName("");
              setSelected(new Set());
              router.refresh();
            })}>Create</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
