"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { MoreHorizontal, Pencil, Trash2, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dropdown, DropdownContent, DropdownItem, DropdownSeparator, DropdownTrigger } from "@/components/ui/dropdown";
import { deleteFinding } from "@/server/actions/findings";

export function FindingActions({ workspaceId, findingId, canEdit, canDelete }: { workspaceId: string; findingId: string; canEdit: boolean; canDelete: boolean }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  return (
    <div className="flex items-center gap-2">
      {canEdit ? (
        <Button asChild variant="secondary" size="sm"><Link href={`/w/${workspaceId}/findings/${findingId}/edit`}><Pencil className="size-4" /> Edit</Link></Button>
      ) : null}
      <Dropdown>
        <DropdownTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="More actions" disabled={pending}><MoreHorizontal className="size-4" /></Button>
        </DropdownTrigger>
        <DropdownContent align="end">
          <DropdownItem
            onSelect={() => {
              void navigator.clipboard.writeText(window.location.href.split("?")[0]);
              toast.success("Link copied");
            }}
          >
            <Link2 className="size-4" /> Copy link
          </DropdownItem>
          {canDelete ? (
            <>
              <DropdownSeparator />
              <DropdownItem
                danger
                onSelect={() => {
                  if (!confirm("Delete this finding? Its sources, review history and comments go with it.")) return;
                  start(async () => {
                    const r = await deleteFinding(workspaceId, findingId);
                    if (!r.ok) return void toast.error(r.error);
                    toast.success("Finding deleted");
                    router.push(`/w/${workspaceId}/findings`);
                  });
                }}
              >
                <Trash2 className="size-4" /> Delete
              </DropdownItem>
            </>
          ) : null}
        </DropdownContent>
      </Dropdown>
    </div>
  );
}
