"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BookOpen, History, Lock, Pin, PinOff, RotateCcw, Trash2, Undo2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { restoreNote, restoreNoteVersion, trashNote, updateNoteMeta } from "@/server/actions/notes";
import { formatDate, timeAgo } from "@/lib/utils";

export type VersionRow = { id: string; version: number; title: string; content_text: string; edited_by_name: string; created_at: string };

export function NoteSide({
  workspaceId,
  noteId,
  isAuthor,
  canEdit,
  canDelete,
  visibility,
  folderId,
  resource,
  pinned,
  deleted,
  folders,
  resources,
  versions,
  authorName,
  createdAt,
}: {
  workspaceId: string;
  noteId: string;
  isAuthor: boolean;
  canEdit: boolean;
  canDelete: boolean;
  visibility: "private" | "shared";
  folderId: string | null;
  resource: { id: string; title: string } | null;
  pinned: boolean;
  deleted: boolean;
  folders: { id: string; name: string }[];
  resources: { id: string; title: string }[];
  versions: VersionRow[];
  authorName: string;
  createdAt: string;
}) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [preview, setPreview] = React.useState<VersionRow | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, msg?: string, after?: () => void) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) return void toast.error(r.error);
      if (msg) toast.success(msg);
      if (after) after();
      else router.refresh();
    });
  const base = `/w/${workspaceId}`;

  if (deleted)
    return (
      <div className="rounded-xl border border-danger/30 bg-danger-soft p-4 text-[13.5px] text-danger">
        <p>This note is in the trash.</p>
        {canDelete ? (
          <Button size="sm" className="mt-3" onClick={() => run(() => restoreNote(workspaceId, noteId), "Restored")} disabled={pending}>
            <Undo2 className="size-3.5" /> Restore
          </Button>
        ) : null}
      </div>
    );

  return (
    <div className="space-y-4">
      <div className="space-y-4 rounded-xl border border-line bg-card p-4">
        <div>
          <p className="mb-1.5 text-[13px] font-medium text-heading">Visibility</p>
          {isAuthor ? (
            <div className="inline-flex rounded-lg border border-line bg-card-muted p-0.5 text-[13px]" role="group" aria-label="Visibility">
              {(["shared", "private"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={visibility === v}
                  disabled={pending}
                  onClick={() => visibility !== v && run(() => updateNoteMeta(workspaceId, noteId, { visibility: v }), v === "shared" ? "Shared with the workspace" : "Now only you can see it")}
                  className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 ${visibility === v ? "bg-card font-medium text-heading shadow-sm" : "text-muted"}`}
                >
                  {v === "shared" ? <Users className="size-3.5" /> : <Lock className="size-3.5" />} {v === "shared" ? "Shared" : "Only me"}
                </button>
              ))}
            </div>
          ) : (
            <p className="flex items-center gap-1.5 text-[13px] text-muted"><Users className="size-3.5" /> Shared by {authorName}</p>
          )}
        </div>
        <Field label="Folder" htmlFor="note-folder-side">
          <Select id="note-folder-side" value={folderId ?? ""} disabled={!canEdit || pending} onChange={(e) => run(() => updateNoteMeta(workspaceId, noteId, { folderId: e.target.value || null }))}>
            <option value="">No folder</option>
            {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </Select>
        </Field>
        <Field label="About a resource" htmlFor="note-res-side">
          <Select id="note-res-side" value={resource?.id ?? ""} disabled={!canEdit || pending} onChange={(e) => run(() => updateNoteMeta(workspaceId, noteId, { resourceId: e.target.value || null }))}>
            <option value="">None</option>
            {resource && !resources.some((r) => r.id === resource.id) ? <option value={resource.id}>{resource.title}</option> : null}
            {resources.map((r) => <option key={r.id} value={r.id}>{r.title.length > 60 ? r.title.slice(0, 60) + "…" : r.title}</option>)}
          </Select>
        </Field>
        {resource ? (
          <Link href={`${base}/library/${resource.id}`} className="flex items-center gap-1.5 text-[13px] text-primary hover:underline">
            <BookOpen className="size-3.5" /> Open {resource.title.length > 40 ? resource.title.slice(0, 40) + "…" : resource.title}
          </Link>
        ) : null}
        <p className="text-[12px] text-muted">By {authorName} · created {formatDate(createdAt)}</p>
        <div className="flex flex-wrap gap-2 border-t border-line pt-3">
          {canEdit ? (
            <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => updateNoteMeta(workspaceId, noteId, { pinned: !pinned }), pinned ? "Unpinned" : "Pinned")}>
              {pinned ? <PinOff className="size-3.5" /> : <Pin className="size-3.5" />} {pinned ? "Unpin" : "Pin"}
            </Button>
          ) : null}
          {canDelete ? (
            <Button
              size="sm"
              variant="danger-ghost"
              disabled={pending}
              onClick={() => confirm("Move this note to the trash?") && run(() => trashNote(workspaceId, noteId), "Moved to trash", () => router.push(`${base}/notes`))}
            >
              <Trash2 className="size-3.5" /> Delete
            </Button>
          ) : null}
        </div>
      </div>

      <div className="rounded-xl border border-line bg-card p-4">
        <p className="mb-2 flex items-center gap-1.5 text-[13px] font-medium text-heading"><History className="size-3.5" /> Version history</p>
        {versions.length ? (
          <ul className="space-y-1">
            {versions.map((v) => (
              <li key={v.id}>
                <button type="button" onClick={() => setPreview(v)} className="w-full rounded-lg px-2 py-1.5 text-left hover:bg-card-muted">
                  <span className="block text-[13px] text-ink">{formatDate(v.created_at, "MMM d, h:mm a")}</span>
                  <span className="block text-[11.5px] text-muted">{v.edited_by_name} · {timeAgo(v.created_at)}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[12.5px] text-muted">Earlier versions appear here as the note changes.</p>
        )}
      </div>

      <Dialog open={!!preview} onOpenChange={(o) => !o && setPreview(null)}>
        {preview ? (
          <DialogContent title={preview.title} description={`Saved ${formatDate(preview.created_at, "MMM d, yyyy 'at' h:mm a")} by ${preview.edited_by_name}`} wide>
            <pre className="max-h-[55vh] overflow-y-auto whitespace-pre-wrap rounded-lg bg-card-muted p-4 font-sans text-[14px] leading-relaxed text-ink">{preview.content_text || "Empty"}</pre>
            <DialogFooter>
              <Button variant="ghost" onClick={() => setPreview(null)}>Close</Button>
              {canEdit ? (
                <Button
                  disabled={pending}
                  onClick={() =>
                    run(() => restoreNoteVersion(workspaceId, noteId, preview.id), "Version restored", () => {
                      setPreview(null);
                      // Reload so the editor picks up the restored content and version.
                      window.location.reload();
                    })
                  }
                >
                  <RotateCcw className="size-3.5" /> Restore this version
                </Button>
              ) : null}
            </DialogFooter>
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}
