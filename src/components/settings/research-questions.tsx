"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addResearchQuestions, deleteResearchQuestion, updateResearchQuestion } from "@/server/actions/workspace";

type Q = { id: string; question: string; findings: number; tasks: number };

function QuestionRow({ q, index, workspaceId, canEdit }: { q: Q; index: number; workspaceId: string; canEdit: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = React.useState(false);
  const [text, setText] = React.useState(q.question);
  const [pending, start] = React.useTransition();

  const save = () =>
    start(async () => {
      const r = await updateResearchQuestion(q.id, workspaceId, text);
      if (!r.ok) return void toast.error(r.error);
      setEditing(false);
      router.refresh();
    });

  const remove = () => {
    const linked = q.findings + q.tasks;
    const msg = linked
      ? `Remove this question? ${q.findings} finding(s) and ${q.tasks} task(s) point to it; they stay, but lose the link.`
      : "Remove this research question?";
    if (!window.confirm(msg)) return;
    start(async () => {
      const r = await deleteResearchQuestion(q.id, workspaceId);
      if (!r.ok) return void toast.error(r.error);
      router.refresh();
    });
  };

  return (
    <li className="flex items-start gap-3 py-3">
      <span className="mt-0.5 inline-flex h-6 min-w-9 items-center justify-center rounded-md bg-lavender-soft px-1.5 text-[12px] font-semibold text-lavender-ink">RQ{index + 1}</span>
      {editing ? (
        <form className="flex flex-1 items-center gap-2" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <Input aria-label={`Edit RQ${index + 1}`} value={text} onChange={(e) => setText(e.target.value)} maxLength={500} autoFocus />
          <Button type="submit" size="icon-sm" variant="secondary" disabled={pending} aria-label="Save question"><Check /></Button>
          <Button type="button" size="icon-sm" variant="ghost" onClick={() => { setText(q.question); setEditing(false); }} aria-label="Cancel"><X /></Button>
        </form>
      ) : (
        <>
          <div className="min-w-0 flex-1">
            <p className="text-[14px] text-ink">{q.question}</p>
            <p className="mt-0.5 text-[12px] text-muted">{q.findings} finding{q.findings === 1 ? "" : "s"} · {q.tasks} task{q.tasks === 1 ? "" : "s"}</p>
          </div>
          {canEdit ? (
            <div className="flex shrink-0 gap-1">
              <Button size="icon-sm" variant="ghost" onClick={() => setEditing(true)} aria-label={`Edit RQ${index + 1}`}><Pencil /></Button>
              <Button size="icon-sm" variant="danger-ghost" disabled={pending} onClick={remove} aria-label={`Remove RQ${index + 1}`}><Trash2 /></Button>
            </div>
          ) : null}
        </>
      )}
    </li>
  );
}

export function ResearchQuestions({ workspaceId, questions, canEdit }: { workspaceId: string; questions: Q[]; canEdit: boolean }) {
  const router = useRouter();
  const [draft, setDraft] = React.useState("");
  const [pending, start] = React.useTransition();

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const r = await addResearchQuestions(workspaceId, [draft]);
      if (!r.ok) return void toast.error(r.fieldErrors ? "Questions need between 3 and 500 characters." : r.error);
      setDraft("");
      router.refresh();
    });
  };

  return (
    <div>
      {questions.length ? (
        <ol className="divide-y divide-line">
          {questions.map((q, i) => <QuestionRow key={q.id} q={q} index={i} workspaceId={workspaceId} canEdit={canEdit} />)}
        </ol>
      ) : (
        <p className="py-2 text-[13.5px] text-muted">No research questions yet. Findings and tasks can be linked to them once you add some.</p>
      )}
      {canEdit ? (
        <form onSubmit={add} className="mt-3 flex gap-2">
          <Input aria-label="New research question" placeholder="Add a research question" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={500} />
          <Button type="submit" variant="secondary" disabled={pending || draft.trim().length < 3}><Plus /> Add</Button>
        </form>
      ) : null}
    </div>
  );
}
