"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { addFindingSource, removeFindingSource } from "@/server/actions/findings";
import { SourceFields, emptySource, toSourceInput } from "./source-fields";

export function AddSourceButton({
  workspaceId,
  findingId,
  resources,
  notes,
  verified,
}: {
  workspaceId: string;
  findingId: string;
  resources: { id: string; title: string }[];
  notes: { id: string; title: string }[];
  verified: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [draft, setDraft] = React.useState(emptySource());
  const [pending, start] = React.useTransition();
  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}><Plus className="size-4" /> Add source</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Add evidence" description={verified ? "This finding is verified. Changing its evidence sends it back for review." : "Link a resource or note, with the page and quote."} wide>
          <SourceFields idPrefix="add-src" value={draft} onChange={setDraft} resources={resources} notes={notes} />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              disabled={pending || !draft.target}
              onClick={() =>
                start(async () => {
                  const r = await addFindingSource(workspaceId, findingId, toSourceInput(draft));
                  if (!r.ok) return void toast.error(r.error);
                  setOpen(false);
                  setDraft(emptySource());
                  router.refresh();
                })
              }
            >
              Add source
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function RemoveSourceButton({ workspaceId, findingId, sourceId, verified }: { workspaceId: string; findingId: string; sourceId: string; verified: boolean }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      className="text-[12px] text-muted hover:text-danger"
      onClick={() => {
        if (!confirm(verified ? "Remove this source? The finding will go back for review." : "Remove this source?")) return;
        start(async () => {
          const r = await removeFindingSource(workspaceId, findingId, sourceId);
          if (!r.ok) toast.error(r.error);
          router.refresh();
        });
      }}
    >
      Remove
    </button>
  );
}
