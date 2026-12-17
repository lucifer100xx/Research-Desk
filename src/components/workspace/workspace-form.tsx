"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { WORKSPACE_COLORS, WORKSPACE_ICONS, WORKSPACE_TYPES } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { createWorkspace, updateWorkspace } from "@/server/actions/workspace";
import { WorkspaceIcon } from "@/components/shell/workspace-icon";

export type WorkspaceFormValues = {
  name: string;
  description: string;
  type: string;
  objectives: string;
  institution: string;
  supervisor_name: string;
  category: string;
  start_date: string;
  deadline: string;
  icon: string;
  color: string;
  tags: string;
  allow_self_review?: boolean;
};

export function WorkspaceForm({ initial, workspaceId, disabled }: { initial?: Partial<WorkspaceFormValues>; workspaceId?: string; disabled?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [v, setV] = useState<WorkspaceFormValues>({
    name: "", description: "", type: "academic", objectives: "", institution: "", supervisor_name: "", category: "",
    start_date: "", deadline: "", icon: "book-open", color: "sage", tags: "", ...initial,
  });
  const set = (k: keyof WorkspaceFormValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setV({ ...v, [k]: e.target.value });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const payload = {
        ...v,
        type: v.type as "academic",
        icon: v.icon as "book-open",
        color: v.color as "sage",
        start_date: v.start_date || null,
        deadline: v.deadline || null,
      };
      const res = workspaceId ? await updateWorkspace(workspaceId, payload) : await createWorkspace(payload);
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        toast.error(res.error);
        return;
      }
      setErrors({});
      if (workspaceId) {
        toast.success("Workspace updated");
        router.refresh();
      } else if (res.data && typeof res.data === "object" && "id" in res.data) {
        router.push(`/w/${(res.data as { id: string }).id}`);
      }
    });
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <fieldset disabled={disabled || pending} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-[1fr_220px]">
          <Field label="Name" htmlFor="name" error={errors.name}>
            <Input id="name" value={v.name} onChange={set("name")} required maxLength={120} />
          </Field>
          <Field label="Type" htmlFor="type">
            <Select id="type" value={v.type} onChange={set("type")}>
              {WORKSPACE_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="Description" htmlFor="description">
          <Textarea id="description" value={v.description} onChange={set("description")} />
        </Field>
        <Field label="Research objectives" htmlFor="objectives">
          <Textarea id="objectives" rows={4} value={v.objectives} onChange={set("objectives")} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Institution" htmlFor="institution"><Input id="institution" value={v.institution} onChange={set("institution")} /></Field>
          <Field label="Supervisor" htmlFor="supervisor_name"><Input id="supervisor_name" value={v.supervisor_name} onChange={set("supervisor_name")} /></Field>
          <Field label="Research category" htmlFor="category"><Input id="category" value={v.category} onChange={set("category")} /></Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Start date" htmlFor="start_date" error={errors.start_date}><Input id="start_date" type="date" value={v.start_date} onChange={set("start_date")} /></Field>
          <Field label="Deadline" htmlFor="deadline" error={errors.deadline}><Input id="deadline" type="date" value={v.deadline} onChange={set("deadline")} /></Field>
          <Field label="Tags" htmlFor="tags" hint="Comma separated"><Input id="tags" value={v.tags} onChange={set("tags")} /></Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="mb-1.5 text-[13px] font-medium text-heading">Icon</p>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Icon">
              {WORKSPACE_ICONS.map((i) => (
                <button key={i} type="button" role="radio" aria-checked={v.icon === i} aria-label={i} onClick={() => setV({ ...v, icon: i })}
                  className={cn("rounded-lg p-0.5 ring-2 ring-transparent", v.icon === i && "ring-primary")}>
                  <WorkspaceIcon icon={i} color={v.color} size={34} />
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-[13px] font-medium text-heading">Colour</p>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Colour">
              {WORKSPACE_COLORS.map((c) => (
                <button key={c} type="button" role="radio" aria-checked={v.color === c} aria-label={c} onClick={() => setV({ ...v, color: c })}
                  className={cn("rounded-lg p-0.5 ring-2 ring-transparent", v.color === c && "ring-primary")}>
                  <WorkspaceIcon icon={v.icon} color={c} size={34} />
                </button>
              ))}
            </div>
          </div>
        </div>
        {workspaceId ? (
          <label className="flex items-start gap-2.5 rounded-lg border border-line bg-bg p-3 text-[13.5px]">
            <input type="checkbox" className="mt-1 accent-[var(--primary)]" checked={!!v.allow_self_review} onChange={(e) => setV({ ...v, allow_self_review: e.target.checked })} />
            <span>
              <span className="font-medium text-heading">Allow reviewers to verify their own work</span>
              <span className="block text-muted">Leave this off for team projects so every verification comes from a second person. Useful for solo research.</span>
            </span>
          </label>
        ) : null}
      </fieldset>
      {!disabled ? (
        <div className="flex justify-end">
          <Button type="submit" disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : null} {workspaceId ? "Save changes" : "Create workspace"}</Button>
        </div>
      ) : null}
    </form>
  );
}
