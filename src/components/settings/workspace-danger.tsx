"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Archive, ArchiveRestore, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { deleteWorkspace, setWorkspaceArchived, updateWorkspace } from "@/server/actions/workspace";

export function SelfReviewToggle({ workspaceId, value, isOwner }: { workspaceId: string; value: boolean; isOwner: boolean }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [shown, setShown] = React.useOptimistic(value);
  return (
    <label className="flex items-start gap-3">
      <input
        type="checkbox"
        className="mt-1 h-4 w-4 accent-[var(--primary)]"
        checked={shown}
        disabled={!isOwner || pending}
        onChange={(e) => {
          const next = e.target.checked;
          start(async () => {
            setShown(next);
            const r = await updateWorkspace(workspaceId, { allow_self_review: next });
            if (!r.ok) return void toast.error(r.error);
            toast.success(next ? "Self-review allowed" : "Self-review turned off");
            router.refresh();
          });
        }}
      />
      <span>
        <span className="block text-[14px] font-medium text-heading">Let people verify their own work</span>
        <span className="block text-[13px] text-muted">
          Off by default for team workspaces, so every source, finding and literature entry gets a second pair of eyes. Turn it on for solo projects.
          {isOwner ? "" : " Only the owner can change this."}
        </span>
      </span>
    </label>
  );
}

export function ArchiveWorkspaceButton({ workspaceId, archived }: { workspaceId: string; archived: boolean }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  return (
    <Button
      variant="secondary"
      disabled={pending}
      onClick={() => {
        if (!archived && !window.confirm("Archive this workspace? It becomes read-only for everyone until you restore it.")) return;
        start(async () => {
          const r = await setWorkspaceArchived(workspaceId, !archived);
          if (!r.ok) return void toast.error(r.error);
          toast.success(archived ? "Workspace restored" : "Workspace archived");
          router.refresh();
        });
      }}
    >
      {archived ? <><ArchiveRestore /> Restore workspace</> : <><Archive /> Archive workspace</>}
    </Button>
  );
}

export function DeleteWorkspaceButton({ workspaceId, name }: { workspaceId: string; name: string }) {
  const [open, setOpen] = React.useState(false);
  const [confirm, setConfirm] = React.useState("");
  const [pending, start] = React.useTransition();
  return (
    <>
      <Button variant="danger-ghost" onClick={() => setOpen(true)}><Trash2 /> Delete workspace</Button>
      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setConfirm(""); }}>
        <DialogContent title="Delete this workspace?" description="This removes every source, uploaded file, note, task, finding and discussion in it. It can't be undone.">
          <Field label={<>Type <span className="font-semibold">{name}</span> to confirm</>} htmlFor="del-ws">
            <Input id="del-ws" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
          </Field>
          <p className="mt-3 text-[12.5px] text-muted">Want a copy first? Download the workspace backup from Reports &amp; Export.</p>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              variant="danger"
              disabled={pending || confirm.trim() !== name}
              onClick={() => start(async () => {
                const r = await deleteWorkspace(workspaceId, confirm);
                // On success the action redirects, so we only get here on failure.
                if (r && !r.ok) toast.error(r.error);
              })}
            >
              {pending ? "Deleting…" : "Delete permanently"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
