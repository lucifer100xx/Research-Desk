"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarPlus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { createEvent, deleteEvent } from "@/server/actions/timeline";

export function AddEventButton({ workspaceId }: { workspaceId: string }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [v, setV] = React.useState({ title: "", kind: "meeting" as "meeting" | "deadline" | "event", starts_at: "", ends_at: "", location: "", notes: "" });
  const [pending, start] = React.useTransition();
  return (
    <>
      <Button onClick={() => setOpen(true)}><CalendarPlus /> Event</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Add to the timeline" description="Supervisor meetings, submission deadlines, conferences.">
          <div className="space-y-3">
            <Field label="Title" htmlFor="ev-title"><Input id="ev-title" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} maxLength={200} /></Field>
            <Field label="Kind" htmlFor="ev-kind">
              <Select id="ev-kind" value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value as typeof v.kind })}>
                <option value="meeting">Meeting</option>
                <option value="deadline">Deadline</option>
                <option value="event">Other event</option>
              </Select>
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Starts" htmlFor="ev-start"><Input id="ev-start" type="datetime-local" value={v.starts_at} onChange={(e) => setV({ ...v, starts_at: e.target.value })} /></Field>
              <Field label="Ends" htmlFor="ev-end" hint="Optional"><Input id="ev-end" type="datetime-local" value={v.ends_at} onChange={(e) => setV({ ...v, ends_at: e.target.value })} /></Field>
            </div>
            <Field label="Location or link" htmlFor="ev-loc" hint="Optional"><Input id="ev-loc" value={v.location} onChange={(e) => setV({ ...v, location: e.target.value })} maxLength={300} /></Field>
            <Field label="Notes" htmlFor="ev-notes" hint="Optional"><Textarea id="ev-notes" rows={2} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} maxLength={4000} /></Field>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={pending || !v.title.trim() || !v.starts_at} onClick={() => start(async () => {
              // datetime-local is the user's local time; send an absolute instant.
              const r = await createEvent(workspaceId, { ...v, starts_at: new Date(v.starts_at).toISOString(), ends_at: v.ends_at ? new Date(v.ends_at).toISOString() : null });
              if (!r.ok) return void toast.error(r.error);
              setOpen(false);
              setV({ title: "", kind: "meeting", starts_at: "", ends_at: "", location: "", notes: "" });
              router.refresh();
            })}>Add</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function DeleteEventButton({ workspaceId, id, title }: { workspaceId: string; id: string; title: string }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  return (
    <Button variant="ghost" size="icon-sm" aria-label={`Delete ${title}`} disabled={pending}
      onClick={() => confirm(`Delete "${title}"?`) && start(async () => {
        const r = await deleteEvent(workspaceId, id);
        if (!r.ok) return void toast.error(r.error);
        router.refresh();
      })}>
      <Trash2 />
    </Button>
  );
}

/** Formats in the reader's own time zone. */
export function LocalTime({ iso, withDate = true }: { iso: string; withDate?: boolean }) {
  const d = new Date(iso);
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {withDate ? d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }) + ", " : ""}
      {d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
    </time>
  );
}
