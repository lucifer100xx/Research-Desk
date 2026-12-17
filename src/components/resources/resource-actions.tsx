"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Archive, ArchiveRestore, Bookmark, BookmarkCheck, ExternalLink, MoreHorizontal, NotebookPen, Pencil, Pin, PinOff, Share2, Sparkles, Trash2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dropdown, DropdownContent, DropdownItem, DropdownSeparator, DropdownTrigger } from "@/components/ui/dropdown";
import { restoreResources, setArchived, toggleBookmark, togglePin, trashResources } from "@/server/actions/resources";

export function ResourceActions({
  workspaceId,
  resourceId,
  url,
  bookmarked,
  pinned,
  archived,
  deleted,
  canEditThis,
  canEditWorkspace,
  canManageWorkspace,
}: {
  workspaceId: string;
  resourceId: string;
  url: string | null;
  bookmarked: boolean;
  pinned: boolean;
  archived: boolean;
  deleted: boolean;
  canEditThis: boolean;
  canEditWorkspace: boolean;
  canManageWorkspace: boolean;
}) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const base = `/w/${workspaceId}`;
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, msg: string, after?: () => void) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) return void toast.error(r.error ?? "Something went wrong");
      toast.success(msg);
      if (after) after();
      else router.refresh();
    });

  if (deleted)
    return (
      <div className="flex gap-2">
        {canEditThis ? (
          <Button size="sm" onClick={() => run(() => restoreResources(workspaceId, [resourceId]), "Restored")} disabled={pending}>
            <Undo2 className="size-3.5" /> Restore from trash
          </Button>
        ) : null}
      </div>
    );

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        variant="secondary"
        disabled={pending}
        aria-pressed={bookmarked}
        onClick={() => run(() => toggleBookmark(workspaceId, resourceId, !bookmarked), bookmarked ? "Removed from starred" : "Starred")}
      >
        {bookmarked ? <BookmarkCheck className="size-3.5 text-primary" /> : <Bookmark className="size-3.5" />}
        {bookmarked ? "Starred" : "Star"}
      </Button>
      {url ? (
        <Button size="sm" variant="secondary" asChild>
          <a href={url} target="_blank" rel="noopener noreferrer nofollow">
            <ExternalLink className="size-3.5" /> Open source
          </a>
        </Button>
      ) : null}
      {canEditThis ? (
        <Button size="sm" variant="secondary" asChild>
          <Link href={`${base}/library/${resourceId}/edit`}>
            <Pencil className="size-3.5" /> Edit
          </Link>
        </Button>
      ) : null}
      <Dropdown>
        <DropdownTrigger asChild>
          <Button size="icon-sm" variant="ghost" aria-label="More actions">
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownTrigger>
        <DropdownContent align="end">
          {canEditWorkspace ? (
            <>
              <DropdownItem asChild>
                <Link href={`${base}/notes/new?resource=${resourceId}`}>
                  <NotebookPen className="size-4" /> Add a note
                </Link>
              </DropdownItem>
              <DropdownItem asChild>
                <Link href={`${base}/findings/new?resource=${resourceId}`}>
                  <Sparkles className="size-4" /> Add a finding
                </Link>
              </DropdownItem>
            </>
          ) : null}
          <DropdownItem
            onSelect={async () => {
              await navigator.clipboard.writeText(window.location.href.split("?")[0]);
              toast.success("Link copied. Only workspace members can open it.");
            }}
          >
            <Share2 className="size-4" /> Copy link
          </DropdownItem>
          {canManageWorkspace ? (
            <DropdownItem onSelect={() => run(() => togglePin(workspaceId, resourceId, !pinned), pinned ? "Unpinned" : "Pinned to overview")}>
              {pinned ? <PinOff className="size-4" /> : <Pin className="size-4" />} {pinned ? "Unpin" : "Pin to overview"}
            </DropdownItem>
          ) : null}
          {canEditThis ? (
            <>
              <DropdownSeparator />
              <DropdownItem onSelect={() => run(() => setArchived(workspaceId, [resourceId], !archived), archived ? "Moved back to the library" : "Archived")}>
                {archived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />} {archived ? "Unarchive" : "Archive"}
              </DropdownItem>
              <DropdownItem
                danger
                onSelect={() =>
                  run(() => trashResources(workspaceId, [resourceId]), "Moved to trash", () => {
                    router.push(`${base}/library`);
                    router.refresh();
                  })
                }
              >
                <Trash2 className="size-4" /> Move to trash
              </DropdownItem>
            </>
          ) : null}
        </DropdownContent>
      </Dropdown>
    </div>
  );
}
