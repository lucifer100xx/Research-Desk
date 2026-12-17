"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Avatar } from "@/components/ui/avatar";
import { TASK_PRIORITY, TASK_STATUS, type TaskPriority, type TaskStatus } from "@/lib/constants";
import { createTask } from "@/server/actions/tasks";
import { cn } from "@/lib/utils";
import type { Option, PersonOption } from "./types";

export function TaskFormDialog({
  workspaceId,
  open,
  onOpenChange,
  people,
  milestones,
  questions,
  defaultStatus = "todo",
  parentId,
  resourceIds,
  title = "New task",
}: {
  workspaceId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  people: PersonOption[];
  milestones: Option[];
  questions: Option[];
  defaultStatus?: TaskStatus;
  parentId?: string;
  resourceIds?: string[];
  title?: string;
}) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [errors, setErrors] = React.useState<Record<string, string[] | undefined>>({});
  const [assignees, setAssignees] = React.useState<string[]>([]);
  const [approval, setApproval] = React.useState(false);

  const submit = (form: FormData) =>
    start(async () => {
      const res = await createTask({
        workspace_id: workspaceId,
        title: String(form.get("title") ?? ""),
        description: String(form.get("description") ?? ""),
        status: (form.get("status") as TaskStatus) ?? defaultStatus,
        priority: (form.get("priority") as TaskPriority) ?? "medium",
        start_date: String(form.get("start_date") ?? ""),
        due_date: String(form.get("due_date") ?? ""),
        milestone_id: (form.get("milestone_id") as string) || null,
        research_question_id: (form.get("research_question_id") as string) || null,
        parent_id: parentId ?? null,
        requires_approval: approval,
        assignees,
        resource_ids: resourceIds ?? [],
      });
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        toast.error(res.error);
        return;
      }
      toast.success(parentId ? "Subtask added" : "Task created");
      setAssignees([]);
      setApproval(false);
      setErrors({});
      onOpenChange(false);
      router.refresh();
    });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={title} wide>
        <form action={submit} className="space-y-4">
          <Field label="Title" htmlFor="task-title" error={errors.title}>
            <Input id="task-title" name="title" required maxLength={300} autoFocus placeholder="e.g. Summarize the 2023 engagement studies" />
          </Field>
          <Field label="Description" htmlFor="task-desc" hint="Optional">
            <Textarea id="task-desc" name="description" rows={3} maxLength={10000} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-4">
            <Field label="Status" htmlFor="task-status">
              <Select id="task-status" name="status" defaultValue={defaultStatus === "completed" ? "todo" : defaultStatus}>
                {TASK_STATUS.filter((s) => s.value !== "completed").map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </Select>
            </Field>
            <Field label="Priority" htmlFor="task-priority">
              <Select id="task-priority" name="priority" defaultValue="medium">
                {(Object.keys(TASK_PRIORITY) as TaskPriority[]).map((p) => (
                  <option key={p} value={p}>{TASK_PRIORITY[p].label}</option>
                ))}
              </Select>
            </Field>
            <Field label="Start" htmlFor="task-start">
              <Input id="task-start" name="start_date" type="date" />
            </Field>
            <Field label="Due" htmlFor="task-due" error={errors.due_date}>
              <Input id="task-due" name="due_date" type="date" />
            </Field>
          </div>
          <fieldset>
            <legend className="mb-1.5 text-[13px] font-medium text-heading">Assign to</legend>
            <div className="flex flex-wrap gap-1.5">
              {people.map((p) => {
                const on = assignees.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setAssignees((a) => (on ? a.filter((x) => x !== p.id) : [...a, p.id]))}
                    className={cn("flex items-center gap-1.5 rounded-full border py-1 pl-1 pr-3 text-[13px]", on ? "border-primary bg-primary-soft text-primary" : "border-line bg-card hover:border-line-strong")}
                  >
                    <Avatar id={p.id} name={p.name} size={20} /> {p.name}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Milestone" htmlFor="task-milestone" hint="Linking tasks to milestones drives the progress bar.">
              <Select id="task-milestone" name="milestone_id" defaultValue="">
                <option value="">None</option>
                {milestones.map((m) => (
                  <option key={m.id} value={m.id}>{m.label}</option>
                ))}
              </Select>
            </Field>
            <Field label="Research question" htmlFor="task-rq">
              <Select id="task-rq" name="research_question_id" defaultValue="">
                <option value="">None</option>
                {questions.map((q) => (
                  <option key={q.id} value={q.id}>{q.label}</option>
                ))}
              </Select>
            </Field>
          </div>
          <label className="flex items-start gap-2.5 rounded-lg border border-line bg-card-muted/50 p-3 text-[13.5px]">
            <Checkbox checked={approval} onCheckedChange={setApproval} className="mt-0.5" />
            <span>
              <span className="font-medium text-heading">Needs supervisor approval</span>
              <span className="block text-[12.5px] text-muted">Only an owner, team leader or supervisor can mark it complete.</span>
            </span>
          </label>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : null} {parentId ? "Add subtask" : "Create task"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
