"use client";

import * as React from "react";
import { Field, Input, Select, Textarea } from "@/components/ui/input";

export type SourceDraft = {
  target: string; // "r:<id>" or "n:<id>"
  kind: "supporting" | "contradicting";
  page_ref: string;
  section: string;
  quote: string;
};

export const emptySource = (target = ""): SourceDraft => ({ target, kind: "supporting", page_ref: "", section: "", quote: "" });

export function toSourceInput(s: SourceDraft) {
  const [t, id] = s.target.split(":");
  return {
    resource_id: t === "r" ? id : null,
    note_id: t === "n" ? id : null,
    kind: s.kind,
    page_ref: s.page_ref,
    section: s.section,
    quote: s.quote,
  };
}

export function SourceFields({
  value,
  onChange,
  resources,
  notes,
  idPrefix,
}: {
  value: SourceDraft;
  onChange: (v: SourceDraft) => void;
  resources: { id: string; title: string }[];
  notes: { id: string; title: string }[];
  idPrefix: string;
}) {
  const set = (k: keyof SourceDraft) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => onChange({ ...value, [k]: e.target.value });
  const short = (t: string) => (t.length > 80 ? t.slice(0, 80) + "…" : t);
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_170px]">
        <Field label="Source" htmlFor={`${idPrefix}-target`}>
          <Select id={`${idPrefix}-target`} value={value.target} onChange={set("target")}>
            <option value="">Choose a resource or note…</option>
            {resources.length ? (
              <optgroup label="Library">
                {resources.map((r) => <option key={r.id} value={`r:${r.id}`}>{short(r.title)}</option>)}
              </optgroup>
            ) : null}
            {notes.length ? (
              <optgroup label="Notes">
                {notes.map((n) => <option key={n.id} value={`n:${n.id}`}>{short(n.title)}</option>)}
              </optgroup>
            ) : null}
          </Select>
        </Field>
        <Field label="This source…" htmlFor={`${idPrefix}-kind`}>
          <Select id={`${idPrefix}-kind`} value={value.kind} onChange={set("kind")}>
            <option value="supporting">Supports it</option>
            <option value="contradicting">Contradicts it</option>
          </Select>
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Page" htmlFor={`${idPrefix}-page`} hint="e.g. 12 or 12–14">
          <Input id={`${idPrefix}-page`} value={value.page_ref} onChange={set("page_ref")} maxLength={60} />
        </Field>
        <Field label="Section" htmlFor={`${idPrefix}-section`} hint="Optional">
          <Input id={`${idPrefix}-section`} value={value.section} onChange={set("section")} maxLength={200} />
        </Field>
      </div>
      <Field label="Quote or data point" htmlFor={`${idPrefix}-quote`} hint="Copy it exactly from the source.">
        <Textarea id={`${idPrefix}-quote`} value={value.quote} onChange={set("quote")} rows={2} maxLength={2000} />
      </Field>
    </div>
  );
}
