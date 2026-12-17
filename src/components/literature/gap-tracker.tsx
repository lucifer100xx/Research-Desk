"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { GAP_STATUS } from "@/lib/literature";
import { createGap, deleteGap, updateGap } from "@/server/actions/literature";

type Gap = { id: string; title: string; description: string | null; status: "open" | "addressed" | "dismissed"; research_question_id: string | null; resource_ids: string[]; created_by: string | null; author: string };

export function GapTracker({
  workspaceId,
  gaps,
  questions,
  sources,
  canWrite,
  canManage,
  userId,
}: {
  workspaceId: string;
  gaps: Gap[];
  questions: { id: string; question: string }[];
  sources: { id: string; title: string }[];
  canWrite: boolean;
  canManage: boolean;
  userId: string;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [pending, start] = React.useTransition();
  const [form, setForm] = React.useState({ title: "", description: "", research_question_id: "", resource_ids: [] as string[] });
  const [filter, setFilter] = React.useState<"open" | "all">("open");
  const title = (id: string) => sources.find((s) => s.id === id)?.title;
  const rqIndex = (id: string | null) => questions.findIndex((q) => q.id === id);
  const shown = gaps.filter((g) => filter === "all" || g.status === "open");

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) return void toast.error(r.error ?? "Something went wrong");
      after?.();
      router.refresh();
    });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1" role="group" aria-label="Gap filter">
          {(["open", "all"] as const).map((f) => (
            <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}
              className={filter === f ? "rounded-md bg-card px-3 py-1.5 text-[13px] font-medium text-heading shadow-sm ring-1 ring-line" : "rounded-md px-3 py-1.5 text-[13px] text-muted hover:text-ink"}>
              {f === "open" ? `Open (${gaps.filter((g) => g.status === "open").length})` : `All (${gaps.length})`}
            </button>
          ))}
        </div>
        {canWrite ? <Button size="sm" onClick={() => setOpen(true)}><Plus /> Record a gap</Button> : null}
      </div>

      {shown.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line-strong px-4 py-10 text-center text-[13.5px] text-muted">
          {gaps.length ? "No open gaps." : "No gaps recorded. When the literature leaves a question unanswered, note it here and link the sources that show it."}
        </p>
      ) : (
        <ul className="space-y-3">
          {shown.map((g) => {
            const n = rqIndex(g.research_question_id);
            const mine = g.created_by === userId;
            return (
              <li key={g.id}>
                <Card className="p-4">
                  <div className="flex flex-wrap items-start gap-2">
                    <Badge tone={GAP_STATUS[g.status].tone}>{GAP_STATUS[g.status].label}</Badge>
                    {n >= 0 ? <span className="rounded bg-lavender/60 px-1.5 py-0.5 text-[11px] font-medium text-heading">RQ{n + 1}</span> : null}
                    <div className="ml-auto flex items-center gap-1">
                      {canWrite ? (
                        <select aria-label={`Status of ${g.title}`} value={g.status} disabled={pending}
                          onChange={(e) => run(() => updateGap(workspaceId, g.id, { status: e.target.value as Gap["status"] }))}
                          className="h-8 rounded-md border border-line bg-card px-2 text-[12.5px]">
                          {(Object.keys(GAP_STATUS) as Gap["status"][]).map((s) => <option key={s} value={s}>{GAP_STATUS[s].label}</option>)}
                        </select>
                      ) : null}
                      {canManage || mine ? (
                        <Button variant="danger-ghost" size="icon-sm" aria-label={`Delete ${g.title}`} disabled={pending}
                          onClick={() => confirm("Delete this gap?") && run(() => deleteGap(workspaceId, g.id))}>
                          <Trash2 />
                        </Button>
                      ) : null}
                    </div>
                  </div>
                  <h3 className="mt-2 font-serif text-[16px] font-semibold text-heading">{g.title}</h3>
                  {g.description ? <p className="mt-1 whitespace-pre-wrap text-[13.5px] text-ink/85">{g.description}</p> : null}
                  {g.resource_ids.length ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {g.resource_ids.map((id) => (title(id) ? (
                        <Link key={id} href={`/w/${workspaceId}/library/${id}`} className="max-w-64 truncate rounded-md border border-line bg-bg px-2 py-0.5 text-[12px] hover:border-line-strong">{title(id)}</Link>
                      ) : null))}
                    </div>
                  ) : null}
                  <p className="mt-2 text-[12px] text-muted">Recorded by {g.author}</p>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Record a research gap" description="Something the literature doesn't answer yet. Link the sources that show the gap." wide>
          <div className="space-y-4">
            <Field label="Gap" htmlFor="gap-title">
              <Input id="gap-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={300} placeholder="e.g. No long-term studies of AI tutoring beyond one semester" />
            </Field>
            <Field label="Details" htmlFor="gap-desc">
              <Textarea id="gap-desc" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={5000} />
            </Field>
            {questions.length ? (
              <Field label="Research question" htmlFor="gap-rq">
                <Select id="gap-rq" value={form.research_question_id} onChange={(e) => setForm({ ...form, research_question_id: e.target.value })}>
                  <option value="">None</option>
                  {questions.map((q, i) => <option key={q.id} value={q.id}>RQ{i + 1}: {q.question}</option>)}
                </Select>
              </Field>
            ) : null}
            {sources.length ? (
              <fieldset>
                <legend className="mb-1.5 text-[13px] font-medium text-heading">Sources that show it</legend>
                <div className="scrollbar-thin max-h-48 space-y-1 overflow-y-auto rounded-lg border border-line p-2">
                  {sources.map((s) => (
                    <label key={s.id} className="flex items-start gap-2 rounded px-1 py-1 text-[13px] hover:bg-card-muted">
                      <Checkbox className="mt-0.5" checked={form.resource_ids.includes(s.id)}
                        onCheckedChange={(on) => setForm({ ...form, resource_ids: on ? [...form.resource_ids, s.id] : form.resource_ids.filter((x) => x !== s.id) })} />
                      {s.title}
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              disabled={pending || form.title.trim().length < 3}
              onClick={() =>
                run(
                  () => createGap(workspaceId, { ...form, research_question_id: form.research_question_id || null }),
                  () => {
                    setOpen(false);
                    setForm({ title: "", description: "", research_question_id: "", resource_ids: [] });
                  },
                )
              }
            >
              Save gap
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
