"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, CheckCircle2, MoreHorizontal, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Dropdown, DropdownContent, DropdownItem, DropdownSeparator, DropdownTrigger } from "@/components/ui/dropdown";
import { Field, Input, Textarea } from "@/components/ui/input";
import { createMilestone, deleteMilestone, moveMilestone, setMilestoneDone, updateMilestone, type MilestoneInput } from "@/server/actions/timeline";

type M = { id: string; title: string; description: string | null; start_date: string | null; due_date: string | null; weight: number; completed_at: string | null };

function MilestoneDialog({ open, onOpenChange, workspaceId, milestone }: { open: boolean; onOpenChange: (o: boolean) => void; workspaceId: string; milestone?: M }) {
  const router = useRouter();
  const [v, setV] = React.useState<MilestoneInput>({
    title: milestone?.title ?? "",
    description: milestone?.description ?? "",
    start_date: milestone?.start_date ?? "",
    due_date: milestone?.due_date ?? "",
    weight: milestone?.weight ?? 1,
  });
  const [errors, setErrors] = React.useState<Record<string, string[] | undefined>>({});
  const [pending, start] = React.useTransition();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={milestone ? "Edit milestone" : "New milestone"}>
        <div className="space-y-3">
          <Field label="Title" htmlFor="ms-title" error={errors.title}><Input id="ms-title" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} maxLength={120} /></Field>
          <Field label="Description" htmlFor="ms-desc"><Textarea id="ms-desc" rows={2} value={v.description ?? ""} onChange={(e) => setV({ ...v, description: e.target.value })} maxLength={2000} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Starts" htmlFor="ms-start"><Input id="ms-start" type="date" value={v.start_date ?? ""} onChange={(e) => setV({ ...v, start_date: e.target.value })} /></Field>
            <Field label="Due" htmlFor="ms-due" error={errors.due_date}><Input id="ms-due" type="date" value={v.due_date ?? ""} onChange={(e) => setV({ ...v, due_date: e.target.value })} /></Field>
          </div>
          <Field label="Weight" htmlFor="ms-weight" error={errors.weight} hint="How much this stage counts toward overall progress, relative to the others. Equal weights mean equal shares.">
            <Input id="ms-weight" type="number" min={0} max={100} step="0.5" value={String(v.weight)} onChange={(e) => setV({ ...v, weight: e.target.value as unknown as number })} />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={pending || !String(v.title).trim()} onClick={() => start(async () => {
            const r = milestone ? await updateMilestone(workspaceId, milestone.id, v) : await createMilestone(workspaceId, v);
            if (!r.ok) {
              setErrors(r.fieldErrors ?? {});
              return void toast.error(r.error);
            }
            onOpenChange(false);
            router.refresh();
          })}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function AddMilestoneButton({ workspaceId }: { workspaceId: string }) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}><Plus /> Milestone</Button>
      {open ? <MilestoneDialog open={open} onOpenChange={setOpen} workspaceId={workspaceId} /> : null}
    </>
  );
}

export function MilestoneMenu({ workspaceId, m, first, last }: { workspaceId: string; m: M; first: boolean; last: boolean }) {
  const router = useRouter();
  const [edit, setEdit] = React.useState(false);
  const [pending, start] = React.useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) return void toast.error(r.error ?? "Something went wrong");
      router.refresh();
    });
  return (
    <>
      <Dropdown>
        <DropdownTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${m.title}`} disabled={pending}><MoreHorizontal /></Button>
        </DropdownTrigger>
        <DropdownContent align="end">
          <DropdownItem onSelect={() => run(() => setMilestoneDone(workspaceId, m.id, !m.completed_at))}>
            {m.completed_at ? <><RotateCcw /> Reopen</> : <><CheckCircle2 /> Mark complete</>}
          </DropdownItem>
          <DropdownItem onSelect={() => setEdit(true)}><Pencil /> Edit</DropdownItem>
          {!first ? <DropdownItem onSelect={() => run(() => moveMilestone(workspaceId, m.id, "up"))}><ArrowUp /> Move up</DropdownItem> : null}
          {!last ? <DropdownItem onSelect={() => run(() => moveMilestone(workspaceId, m.id, "down"))}><ArrowDown /> Move down</DropdownItem> : null}
          <DropdownSeparator />
          <DropdownItem danger onSelect={() => confirm(`Delete "${m.title}"? Its tasks stay but lose the milestone.`) && run(() => deleteMilestone(workspaceId, m.id))}><Trash2 /> Delete</DropdownItem>
        </DropdownContent>
      </Dropdown>
      {edit ? <MilestoneDialog open={edit} onOpenChange={setEdit} workspaceId={workspaceId} milestone={m} /> : null}
    </>
  );
}
