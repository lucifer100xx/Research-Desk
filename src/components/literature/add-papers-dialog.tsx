"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { addToReview } from "@/server/actions/literature";

export type Candidate = { id: string; title: string; year: number | null; authors: string; type: string };

export function AddPapersButton({ workspaceId, candidates }: { workspaceId: string; candidates: Candidate[] }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState("");
  const [picked, setPicked] = React.useState<Set<string>>(new Set());
  const [pending, start] = React.useTransition();
  const shown = candidates.filter((c) => !q || `${c.title} ${c.authors} ${c.year ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  const toggle = (id: string, on: boolean) => {
    const next = new Set(picked);
    if (on) next.add(id);
    else next.delete(id);
    setPicked(next);
  };
  return (
    <>
      <Button onClick={() => setOpen(true)}><Plus /> Add sources</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Add sources to the review" description="New entries start in screening. Only sources from your library can be added." wide>
          {candidates.length === 0 ? (
            <p className="py-6 text-center text-[13.5px] text-muted">Every library source is already in the review. Add more to the library first.</p>
          ) : (
            <>
              <label className="relative block">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by title, author or year" aria-label="Filter sources"
                  className="h-10 w-full rounded-lg border border-line bg-card pl-9 pr-3 text-[14px] focus:border-primary focus:outline-none" />
              </label>
              <div className="mt-2 flex items-center justify-between text-[12.5px] text-muted">
                <span>{picked.size} selected</span>
                <button type="button" className="hover:text-ink" onClick={() => setPicked(new Set(shown.map((c) => c.id)))}>Select all shown</button>
              </div>
              <ul className="scrollbar-thin mt-2 max-h-[50vh] divide-y divide-line overflow-y-auto rounded-lg border border-line">
                {shown.map((c) => (
                  <li key={c.id}>
                    <label className="flex cursor-pointer items-start gap-3 px-3 py-2.5 hover:bg-card-muted">
                      <Checkbox className="mt-0.5" checked={picked.has(c.id)} onCheckedChange={(v) => toggle(c.id, v)} />
                      <span className="min-w-0">
                        <span className="block text-[13.5px] font-medium text-heading">{c.title}</span>
                        <span className="block truncate text-[12px] text-muted">{[c.authors, c.year, c.type].filter(Boolean).join(" · ")}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              disabled={pending || picked.size === 0}
              onClick={() =>
                start(async () => {
                  const r = await addToReview(workspaceId, [...picked]);
                  if (!r.ok) return void toast.error(r.error);
                  toast.success(`${r.data.added} source${r.data.added === 1 ? "" : "s"} added to screening`);
                  setPicked(new Set());
                  setOpen(false);
                  router.refresh();
                })
              }
            >
              Add {picked.size || ""} to review
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
