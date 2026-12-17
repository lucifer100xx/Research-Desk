"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { WorkspaceIcon } from "@/components/shell/workspace-icon";
import { WORKSPACE_COLORS, WORKSPACE_ICONS, WORKSPACE_TYPES, type WorkspaceType } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { updateWorkspace } from "@/server/actions/workspace";

export type WorkspaceFields = {
  name: string;
  description: string;
  type: WorkspaceType;
  objectives: string;
  institution: string;
  supervisor_name: string;
  category: string;
  start_date: string;
  deadline: string;
  icon: (typeof WORKSPACE_ICONS)[number];
  color: (typeof WORKSPACE_COLORS)[number];
  tags: string;
};

export function WorkspaceForm({ workspaceId, initial, readOnly }: { workspaceId: string; initial: WorkspaceFields; readOnly: boolean }) {
  const router = useRouter();
  const [v, setV] = React.useState(initial);
  const [errors, setErrors] = React.useState<Record<string, string[] | undefined>>({});
  const [pending, start] = React.useTransition();
  const dirty = JSON.stringify(v) !== JSON.stringify(initial);
  const set = <K extends keyof WorkspaceFields>(k: K, val: WorkspaceFields[K]) => setV((p) => ({ ...p, [k]: val }));

  function save(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const r = await updateWorkspace(workspaceId, {
        ...v,
        start_date: v.start_date || null,
        deadline: v.deadline || null,
      });
      if (!r.ok) {
        setErrors(r.fieldErrors ?? {});
        return void toast.error(r.error);
      }
      setErrors({});
      toast.success("Workspace details saved");
      router.refresh();
    });
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <fieldset disabled={readOnly || pending} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="ws-name" error={errors.name} className="sm:col-span-2">
            <Input id="ws-name" value={v.name} onChange={(e) => set("name", e.target.value)} maxLength={120} required />
          </Field>
          <Field label="Type" htmlFor="ws-type">
            <Select id="ws-type" value={v.type} onChange={(e) => set("type", e.target.value as WorkspaceType)}>
              {WORKSPACE_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </Select>
          </Field>
          <Field label="Category" htmlFor="ws-cat" hint="Your field or subject area.">
            <Input id="ws-cat" value={v.category} onChange={(e) => set("category", e.target.value)} maxLength={120} />
          </Field>
          <Field label="Description" htmlFor="ws-desc" className="sm:col-span-2" error={errors.description}>
            <Textarea id="ws-desc" rows={3} value={v.description} onChange={(e) => set("description", e.target.value)} maxLength={2000} />
          </Field>
          <Field label="Objectives" htmlFor="ws-obj" className="sm:col-span-2" error={errors.objectives}>
            <Textarea id="ws-obj" rows={3} value={v.objectives} onChange={(e) => set("objectives", e.target.value)} maxLength={4000} />
          </Field>
          <Field label="Institution" htmlFor="ws-inst">
            <Input id="ws-inst" value={v.institution} onChange={(e) => set("institution", e.target.value)} maxLength={200} />
          </Field>
          <Field label="Supervisor" htmlFor="ws-sup" hint="Shown on reports. Supervisors still need an invitation to see the workspace.">
            <Input id="ws-sup" value={v.supervisor_name} onChange={(e) => set("supervisor_name", e.target.value)} maxLength={200} />
          </Field>
          <Field label="Start date" htmlFor="ws-start" error={errors.start_date}>
            <Input id="ws-start" type="date" value={v.start_date} onChange={(e) => set("start_date", e.target.value)} />
          </Field>
          <Field label="Deadline" htmlFor="ws-deadline" error={errors.deadline}>
            <Input id="ws-deadline" type="date" value={v.deadline} onChange={(e) => set("deadline", e.target.value)} />
          </Field>
          <Field label="Tags" htmlFor="ws-tags" hint="Separate with commas." className="sm:col-span-2">
            <Input id="ws-tags" value={v.tags} onChange={(e) => set("tags", e.target.value)} />
          </Field>
        </div>

        <div>
          <p className="mb-1.5 text-[13px] font-medium text-heading" id="ws-icon-label">Icon and colour</p>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-labelledby="ws-icon-label">
            {WORKSPACE_ICONS.map((icon) => (
              <button
                key={icon}
                type="button"
                role="radio"
                aria-checked={v.icon === icon}
                aria-label={icon.replace(/-/g, " ")}
                onClick={() => set("icon", icon)}
                className={cn("rounded-xl border p-1 transition-colors", v.icon === icon ? "border-primary" : "border-transparent hover:border-line")}
              >
                <WorkspaceIcon icon={icon} color={v.color} size={34} />
              </button>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Colour">
            {WORKSPACE_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={v.color === c}
                onClick={() => set("color", c)}
                className={cn("rounded-full border px-3 py-1 text-[12.5px] capitalize", v.color === c ? "border-primary bg-primary-soft text-primary" : "border-line text-muted hover:text-ink")}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
      </fieldset>
      {readOnly ? (
        <p className="text-[12.5px] text-muted">Only the owner and team leaders can change these details.</p>
      ) : (
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={!dirty || pending}>{pending ? "Saving…" : "Save changes"}</Button>
          {dirty ? <Button type="button" variant="ghost" onClick={() => { setV(initial); setErrors({}); }}>Discard</Button> : null}
        </div>
      )}
    </form>
  );
}
