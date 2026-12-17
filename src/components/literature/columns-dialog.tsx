"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Columns3, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { addColumn, deleteColumn, renameColumn } from "@/server/actions/literature";

export function ColumnsButton({ workspaceId, columns }: { workspaceId: string; columns: { id: string; label: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [label, setLabel] = React.useState("");
  const [pending, start] = React.useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) return void toast.error(r.error ?? "Something went wrong");
      after?.();
      router.refresh();
    });
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}><Columns3 /> Columns</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Custom columns" description="Add the comparison points your team cares about, like 'Country' or 'Model used'. Everyone in the workspace sees them.">
          {columns.length ? (
            <ul className="space-y-2">
              {columns.map((c) => (
                <li key={c.id} className="flex items-center gap-2">
                  <Input
                    defaultValue={c.label}
                    aria-label={`Rename ${c.label}`}
                    maxLength={60}
                    onBlur={(e) => {
                      const v = e.target.value.trim();
                      if (v && v !== c.label) run(() => renameColumn(workspaceId, c.id, v));
                    }}
                  />
                  <Button
                    variant="danger-ghost"
                    size="icon"
                    aria-label={`Delete ${c.label}`}
                    disabled={pending}
                    onClick={() => confirm(`Delete the "${c.label}" column? Its values will no longer be shown.`) && run(() => deleteColumn(workspaceId, c.id))}
                  >
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-muted">No custom columns yet.</p>
          )}
          <form
            className="mt-4 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (label.trim()) run(() => addColumn(workspaceId, label), () => setLabel(""));
            }}
          >
            <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="New column name" aria-label="New column name" maxLength={60} />
            <Button type="submit" disabled={pending || !label.trim()}>Add</Button>
          </form>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
