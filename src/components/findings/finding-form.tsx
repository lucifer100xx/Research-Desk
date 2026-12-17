"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { createFinding, updateFinding } from "@/server/actions/findings";
import { SourceFields, emptySource, toSourceInput, type SourceDraft } from "./source-fields";

type Initial = {
  title: string;
  body: string;
  category: string | null;
  confidence: "low" | "medium" | "high";
  contradictory_evidence: string | null;
  question_ids: string[];
};

export function FindingForm({
  workspaceId,
  findingId,
  initial,
  questions,
  resources,
  notes,
  defaultSource,
}: {
  workspaceId: string;
  findingId?: string;
  initial?: Initial;
  questions: { id: string; question: string }[];
  resources: { id: string; title: string }[];
  notes: { id: string; title: string }[];
  defaultSource?: string;
}) {
  const router = useRouter();
  const editing = !!findingId;
  const [pending, start] = React.useTransition();
  const [errors, setErrors] = React.useState<Record<string, string[] | undefined>>({});
  const [v, setV] = React.useState<Initial>(initial ?? { title: "", body: "", category: "", confidence: "medium", contradictory_evidence: "", question_ids: [] });
  const [sources, setSources] = React.useState<SourceDraft[]>(editing ? [] : [emptySource(defaultSource)]);

  const submit = (send: boolean) =>
    start(async () => {
      const filled = sources.filter((s) => s.target);
      const res = editing
        ? await updateFinding(workspaceId, findingId!, { ...v, category: v.category ?? "", contradictory_evidence: v.contradictory_evidence ?? "" })
        : await createFinding({ workspace_id: workspaceId, ...v, sources: filled.map(toSourceInput), submit: send });
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        return void toast.error(res.error);
      }
      toast.success(editing ? "Saved" : send ? "Finding sent for review" : "Draft saved");
      const id = editing ? findingId! : (res.data as { id: string }).id;
      router.push(`/w/${workspaceId}/findings/${id}`);
      router.refresh();
    });

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        submit(false);
      }}
    >
      <Card className="space-y-4 p-5">
        <Field label="Finding" htmlFor="f-title" error={errors.title} hint="State it as a claim someone could check.">
          <Input id="f-title" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} required minLength={3} maxLength={300} placeholder="e.g. AI tutoring raised engagement but not exam scores in first-year maths" />
        </Field>
        <Field label="Explanation" htmlFor="f-body" hint="What the evidence shows, and its limits.">
          <Textarea id="f-body" rows={5} value={v.body} onChange={(e) => setV({ ...v, body: e.target.value })} maxLength={20000} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Confidence" htmlFor="f-conf" hint="Your judgement of how well the evidence supports it.">
            <Select id="f-conf" value={v.confidence} onChange={(e) => setV({ ...v, confidence: e.target.value as Initial["confidence"] })}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </Select>
          </Field>
          <Field label="Category" htmlFor="f-cat" hint="Optional, e.g. Engagement">
            <Input id="f-cat" value={v.category ?? ""} onChange={(e) => setV({ ...v, category: e.target.value })} maxLength={80} />
          </Field>
        </div>
        <Field label="Contradicting evidence or caveats" htmlFor="f-contra" hint="Optional. Note anything that cuts the other way.">
          <Textarea id="f-contra" rows={2} value={v.contradictory_evidence ?? ""} onChange={(e) => setV({ ...v, contradictory_evidence: e.target.value })} maxLength={5000} />
        </Field>
        {questions.length ? (
          <fieldset>
            <legend className="mb-1.5 text-[13px] font-medium text-heading">Research questions it answers</legend>
            <div className="space-y-1.5">
              {questions.map((q) => (
                <label key={q.id} className="flex items-start gap-2.5 text-[13.5px]">
                  <Checkbox
                    className="mt-0.5"
                    checked={v.question_ids.includes(q.id)}
                    onCheckedChange={(c) => setV({ ...v, question_ids: c ? [...v.question_ids, q.id] : v.question_ids.filter((x) => x !== q.id) })}
                  />
                  {q.question}
                </label>
              ))}
            </div>
          </fieldset>
        ) : null}
      </Card>

      {!editing ? (
        <Card className="space-y-4 p-5">
          <div>
            <h2 className="text-[17px] font-semibold">Evidence</h2>
            <p className="text-[13px] text-muted">Every finding should point to where it came from. A finding needs at least one source before it can be reviewed.</p>
          </div>
          {sources.map((s, i) => (
            <div key={i} className="relative rounded-xl border border-line bg-bg/60 p-4">
              {sources.length > 1 ? (
                <button type="button" onClick={() => setSources(sources.filter((_, j) => j !== i))} className="absolute right-3 top-3 text-muted hover:text-danger" aria-label={`Remove source ${i + 1}`}>
                  <Trash2 className="size-4" />
                </button>
              ) : null}
              <SourceFields idPrefix={`src-${i}`} value={s} onChange={(nv) => setSources(sources.map((x, j) => (j === i ? nv : x)))} resources={resources} notes={notes} />
            </div>
          ))}
          <Button type="button" variant="ghost" size="sm" onClick={() => setSources([...sources, emptySource()])}>
            <Plus className="size-4" /> Add another source
          </Button>
        </Card>
      ) : null}

      <div className="sticky bottom-20 z-10 flex justify-end gap-2 rounded-xl border border-line bg-card/95 p-3 shadow-sm backdrop-blur lg:bottom-4">
        <Button type="button" variant="ghost" onClick={() => router.back()}>Cancel</Button>
        <Button type="submit" variant={editing ? "primary" : "secondary"} disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : null} {editing ? "Save changes" : "Save draft"}
        </Button>
        {!editing ? (
          <Button type="button" disabled={pending || !sources.some((s) => s.target)} onClick={() => submit(true)}>
            Save and request review
          </Button>
        ) : null}
      </div>
    </form>
  );
}
