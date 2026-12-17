"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { LIT_FIELDS, RELEVANCE, customValue, type LitFieldKey } from "@/lib/literature";
import { updateEntry } from "@/server/actions/literature";

type Values = Record<LitFieldKey, string> & { relevance: "" | "high" | "medium" | "low" };

export function EntryForm({
  workspaceId,
  entryId,
  initial,
  custom,
  columns,
  readOnly,
  approved,
}: {
  workspaceId: string;
  entryId: string;
  initial: Partial<Record<LitFieldKey, string | null>> & { relevance: string | null };
  custom: unknown;
  columns: { id: string; label: string }[];
  readOnly: boolean;
  approved: boolean;
}) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const start0 = React.useMemo(() => {
    const v = Object.fromEntries(LIT_FIELDS.map((f) => [f.key, initial[f.key] ?? ""])) as Values;
    v.relevance = (initial.relevance ?? "") as Values["relevance"];
    return v;
  }, [initial]);
  const [v, setV] = React.useState<Values>(start0);
  const [c, setC] = React.useState<Record<string, string>>(() => Object.fromEntries(columns.map((col) => [col.id, customValue(custom, col.id)])));
  const dirty = JSON.stringify(v) !== JSON.stringify(start0) || columns.some((col) => (c[col.id] ?? "") !== customValue(custom, col.id));

  React.useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const save = () =>
    start(async () => {
      const { relevance, ...fields } = v;
      // Keep custom values for columns that were deleted, so restoring a column restores its data.
      const base = custom && typeof custom === "object" && !Array.isArray(custom) ? (custom as Record<string, string>) : {};
      const r = await updateEntry(workspaceId, entryId, { ...fields, relevance: relevance || null, custom: { ...base, ...c } });
      if (!r.ok) return void toast.error(r.error);
      toast.success(r.data.approvalCleared ? "Saved. The entry needs approval again." : "Saved");
      router.refresh();
    });

  if (readOnly) {
    return (
      <dl className="space-y-4">
        {LIT_FIELDS.map((f) => (
          <div key={f.key}>
            <dt className="text-[12px] font-medium uppercase tracking-wide text-muted">{f.label}</dt>
            <dd className="mt-0.5 whitespace-pre-wrap text-[14px]">{v[f.key] || <span className="text-muted">Not recorded</span>}</dd>
          </div>
        ))}
        {columns.map((col) => (
          <div key={col.id}>
            <dt className="text-[12px] font-medium uppercase tracking-wide text-muted">{col.label}</dt>
            <dd className="mt-0.5 whitespace-pre-wrap text-[14px]">{c[col.id] || <span className="text-muted">Not recorded</span>}</dd>
          </div>
        ))}
      </dl>
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      {approved ? <p className="rounded-lg bg-sage-soft px-3 py-2 text-[13px] text-sage-ink">This entry is approved. Saving changes removes the approval until a reviewer looks again.</p> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        {LIT_FIELDS.map((f) => (
          <Field key={f.key} label={f.label} htmlFor={`lit-${f.key}`} className={f.long ? "sm:col-span-2" : undefined}>
            {f.long ? (
              <Textarea id={`lit-${f.key}`} rows={3} value={v[f.key]} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} maxLength={10000} />
            ) : (
              <Input id={`lit-${f.key}`} value={v[f.key]} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} maxLength={500} />
            )}
          </Field>
        ))}
        <Field label="Relevance to your research" htmlFor="lit-relevance">
          <Select id="lit-relevance" value={v.relevance} onChange={(e) => setV({ ...v, relevance: e.target.value as Values["relevance"] })}>
            <option value="">Not rated</option>
            {(Object.keys(RELEVANCE) as (keyof typeof RELEVANCE)[]).map((k) => <option key={k} value={k}>{RELEVANCE[k].short}</option>)}
          </Select>
        </Field>
        {columns.map((col) => (
          <Field key={col.id} label={col.label} htmlFor={`lit-c-${col.id}`}>
            <Input id={`lit-c-${col.id}`} value={c[col.id] ?? ""} onChange={(e) => setC({ ...c, [col.id]: e.target.value })} maxLength={2000} />
          </Field>
        ))}
      </div>
      <div className="sticky bottom-20 z-10 flex items-center justify-end gap-3 rounded-xl border border-line bg-card/95 p-3 shadow-sm backdrop-blur lg:bottom-4">
        <span className="text-[12.5px] text-muted">{dirty ? "Unsaved changes" : "All changes saved"}</span>
        <Button type="submit" disabled={pending || !dirty}>{pending ? <Loader2 className="animate-spin" /> : null} Save entry</Button>
      </div>
    </form>
  );
}
