"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Field, Select, Textarea } from "@/components/ui/input";
import { screenEntry } from "@/server/actions/literature";
import { EXCLUSION_REASONS } from "@/lib/literature";

export function ScreeningButtons({ workspaceId, entryId, status, title }: { workspaceId: string; entryId: string; status: "pending" | "included" | "excluded"; title: string }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [open, setOpen] = React.useState(false);
  const [preset, setPreset] = React.useState(EXCLUSION_REASONS[0]);
  const [other, setOther] = React.useState("");
  const run = (s: "pending" | "included" | "excluded", reason?: string) =>
    start(async () => {
      const r = await screenEntry(workspaceId, entryId, s, reason);
      if (!r.ok) return void toast.error(r.error);
      setOpen(false);
      router.refresh();
    });
  const reason = preset === "other" ? other.trim() : preset;
  return (
    <div className="flex flex-wrap gap-1.5">
      {status !== "included" ? (
        <Button size="sm" variant="secondary" disabled={pending} onClick={() => run("included")} aria-label={`Include ${title}`}><Check className="text-sage-ink" /> Include</Button>
      ) : null}
      {status !== "excluded" ? (
        <Button size="sm" variant="secondary" disabled={pending} onClick={() => setOpen(true)} aria-label={`Exclude ${title}`}><X className="text-danger" /> Exclude</Button>
      ) : null}
      {status !== "pending" ? (
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => run("pending")} aria-label={`Move ${title} back to screening`}><RotateCcw /> Undo</Button>
      ) : null}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Exclude this source" description="Record why, so the decision can be checked and reported later.">
          <p className="mb-3 line-clamp-2 text-[13.5px] font-medium text-heading">{title}</p>
          <Field label="Reason" htmlFor={`ex-${entryId}`}>
            <Select id={`ex-${entryId}`} value={preset} onChange={(e) => setPreset(e.target.value)}>
              {EXCLUSION_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
              <option value="other">Other reason…</option>
            </Select>
          </Field>
          {preset === "other" ? (
            <Field label="Describe the reason" htmlFor={`ex-o-${entryId}`} className="mt-3">
              <Textarea id={`ex-o-${entryId}`} rows={2} value={other} onChange={(e) => setOther(e.target.value)} maxLength={500} />
            </Field>
          ) : null}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="danger" disabled={pending || !reason} onClick={() => run("excluded", reason)}>Exclude</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
