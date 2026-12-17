"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BookOpen, Check, GitBranch, Link2, Loader2, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { TASK_PRIORITY, TASK_STATUS, TASK_STATUS_LABEL, type TaskPriority, type TaskStatus } from "@/lib/constants";
import {
  addChecklistItem,
  deleteChecklistItem,
  deleteTask,
  linkResources,
  moveTask,
  setAssignees,
  setDependency,
  toggleChecklistItem,
  unlinkResource,
  updateTask,
} from "@/server/actions/tasks";
import { cn, formatShortDate, isOverdue } from "@/lib/utils";
import { TaskFormDialog } from "./task-form-dialog";
import type { Option, PersonOption } from "./types";

type Run = (fn: () => Promise<{ ok: boolean; error?: string }>, success?: string) => void;

function useRun(): [boolean, Run] {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const run: Run = (fn, success) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) return void toast.error(r.error ?? "Something went wrong");
      if (success) toast.success(success);
      router.refresh();
    });
  return [pending, run];
}

export type TaskDetailData = {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  start_date: string | null;
  due_date: string | null;
  milestone_id: string | null;
  research_question_id: string | null;
  requires_approval: boolean;
  completion_evidence: string | null;
  assignees: string[];
  checklist: { id: string; label: string; done: boolean }[];
  subtasks: { id: string; title: string; status: TaskStatus; due_date: string | null }[];
  resources: { id: string; title: string }[];
  dependsOn: { id: string; title: string; status: TaskStatus }[];
};

export function TaskMain({
  workspaceId,
  task,
  canEdit,
  people,
  milestones,
  questions,
  library,
  otherTasks,
}: {
  workspaceId: string;
  task: TaskDetailData;
  canEdit: boolean;
  people: PersonOption[];
  milestones: Option[];
  questions: Option[];
  library: Option[];
  otherTasks: Option[];
}) {
  const [pending, run] = useRun();
  const [editing, setEditing] = React.useState(false);
  const [subOpen, setSubOpen] = React.useState(false);
  const [linkOpen, setLinkOpen] = React.useState(false);
  const [item, setItem] = React.useState("");
  const router = useRouter();
  const [, startToggle] = React.useTransition();
  const [checklist, setOptimistic] = React.useOptimistic(task.checklist, (state, change: { id: string; done: boolean }) =>
    state.map((c) => (c.id === change.id ? { ...c, done: change.done } : c)),
  );
  const toggle = (id: string, value: boolean) =>
    startToggle(async () => {
      setOptimistic({ id, done: value });
      const r = await toggleChecklistItem(workspaceId, task.id, id, value);
      if (!r.ok) toast.error(r.error);
      router.refresh();
    });
  const done = checklist.filter((c) => c.done).length;
  const base = `/w/${workspaceId}`;

  return (
    <div className="space-y-8">
      {editing ? (
        <form
          className="space-y-3"
          action={(f) =>
            run(async () => {
              const r = await updateTask(workspaceId, task.id, { title: String(f.get("title")), description: String(f.get("description") ?? "") });
              if (r.ok) setEditing(false);
              return r;
            }, "Saved")
          }
        >
          <Field label="Title" htmlFor="t-title"><Input id="t-title" name="title" defaultValue={task.title} required maxLength={300} /></Field>
          <Field label="Description" htmlFor="t-desc"><Textarea id="t-desc" name="description" defaultValue={task.description ?? ""} rows={6} maxLength={10000} /></Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
            <Button type="submit" disabled={pending}>Save</Button>
          </div>
        </form>
      ) : (
        <section>
          <div className="flex items-start justify-between gap-3">
            <h1 className="text-[26px] font-semibold leading-tight">{task.title}</h1>
            {canEdit ? <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>Edit</Button> : null}
          </div>
          {task.description ? (
            <p className="mt-3 whitespace-pre-wrap text-[14.5px] leading-relaxed text-ink">{task.description}</p>
          ) : (
            <p className="mt-3 text-[13.5px] text-muted">No description.</p>
          )}
        </section>
      )}

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-[17px] font-semibold">Checklist</h2>
          {checklist.length ? <span className="text-[12.5px] text-muted">{done} of {checklist.length}</span> : null}
        </div>
        {checklist.length ? <Progress value={(done / checklist.length) * 100} className="mb-3" /> : null}
        <ul className="space-y-1">
          {checklist.map((c) => (
            <li key={c.id} className="group flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-card-muted/60">
              <Checkbox
                checked={c.done}
                disabled={!canEdit}
                onCheckedChange={(v) => toggle(c.id, v)}
                aria-label={c.label}
              />
              <span className={cn("flex-1 text-[14px]", c.done && "text-muted line-through")}>{c.label}</span>
              {canEdit ? (
                <button type="button" aria-label={`Remove ${c.label}`} className="text-muted opacity-0 hover:text-danger focus:opacity-100 group-hover:opacity-100" onClick={() => run(() => deleteChecklistItem(workspaceId, task.id, c.id))}>
                  <X className="size-4" />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
        {canEdit ? (
          <form
            className="mt-2 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!item.trim()) return;
              run(async () => {
                const r = await addChecklistItem(workspaceId, task.id, item);
                if (r.ok) setItem("");
                return r;
              });
            }}
          >
            <Input value={item} onChange={(e) => setItem(e.target.value)} placeholder="Add an item" aria-label="New checklist item" maxLength={300} />
            <Button type="submit" variant="secondary" disabled={pending || !item.trim()}><Plus className="size-4" /> Add</Button>
          </form>
        ) : null}
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-[17px] font-semibold">Subtasks</h2>
          {canEdit ? <Button size="sm" variant="ghost" onClick={() => setSubOpen(true)}><Plus className="size-4" /> Add subtask</Button> : null}
        </div>
        {task.subtasks.length ? (
          <ul className="divide-y divide-line rounded-xl border border-line bg-card">
            {task.subtasks.map((s) => (
              <li key={s.id}>
                <Link href={`${base}/tasks/${s.id}`} className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-card-muted/50">
                  <GitBranch className="size-4 text-muted" />
                  <span className={cn("flex-1 text-[14px]", s.status === "completed" && "text-muted line-through")}>{s.title}</span>
                  {s.due_date ? <span className={cn("text-[12px] text-muted", isOverdue(s.due_date, s.status) && "text-danger")}>{formatShortDate(s.due_date)}</span> : null}
                  <Badge>{TASK_STATUS_LABEL[s.status]}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[13.5px] text-muted">No subtasks.</p>
        )}
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-[17px] font-semibold">Linked resources</h2>
          {canEdit ? <Button size="sm" variant="ghost" onClick={() => setLinkOpen(true)}><Link2 className="size-4" /> Link resource</Button> : null}
        </div>
        {task.resources.length ? (
          <ul className="space-y-1.5">
            {task.resources.map((r) => (
              <li key={r.id} className="flex items-center gap-2 rounded-lg border border-line bg-card px-3 py-2">
                <BookOpen className="size-4 text-muted" />
                <Link href={`${base}/library/${r.id}`} className="flex-1 truncate text-[14px] hover:text-primary">{r.title}</Link>
                {canEdit ? (
                  <button type="button" aria-label={`Unlink ${r.title}`} className="text-muted hover:text-danger" onClick={() => run(() => unlinkResource(workspaceId, task.id, r.id))}>
                    <X className="size-4" />
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[13.5px] text-muted">No resources linked.</p>
        )}
      </section>

      <section>
        <h2 className="mb-2 text-[17px] font-semibold">Blocked by</h2>
        {task.dependsOn.length ? (
          <ul className="mb-2 space-y-1.5">
            {task.dependsOn.map((d) => (
              <li key={d.id} className="flex items-center gap-2 text-[14px]">
                <span className={cn("size-2 rounded-full", d.status === "completed" ? "bg-sage" : "bg-peach")} />
                <Link href={`${base}/tasks/${d.id}`} className="flex-1 hover:text-primary">{d.title}</Link>
                <span className="text-[12px] text-muted">{TASK_STATUS_LABEL[d.status]}</span>
                {canEdit ? (
                  <button type="button" aria-label="Remove dependency" className="text-muted hover:text-danger" onClick={() => run(() => setDependency(workspaceId, task.id, d.id, false))}>
                    <X className="size-4" />
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mb-2 text-[13.5px] text-muted">Nothing is blocking this task.</p>
        )}
        {canEdit && otherTasks.length ? (
          <Select
            aria-label="Add a blocking task"
            value=""
            onChange={(e) => e.target.value && run(() => setDependency(workspaceId, task.id, e.target.value, true))}
            className="max-w-sm"
          >
            <option value="">Add a task this depends on…</option>
            {otherTasks.filter((o) => !task.dependsOn.some((d) => d.id === o.id)).map((o) => (
              <option key={o.id} value={o.id}>{o.label}</option>
            ))}
          </Select>
        ) : null}
      </section>

      <TaskFormDialog workspaceId={workspaceId} open={subOpen} onOpenChange={setSubOpen} people={people} milestones={milestones} questions={questions} parentId={task.id} title="New subtask" />
      <ResourcePicker
        open={linkOpen}
        onOpenChange={setLinkOpen}
        library={library.filter((l) => !task.resources.some((r) => r.id === l.id))}
        onPick={(ids) => run(async () => {
          const r = await linkResources(workspaceId, task.id, ids);
          if (r.ok) setLinkOpen(false);
          return r;
        }, "Linked")}
      />
    </div>
  );
}

function ResourcePicker({ open, onOpenChange, library, onPick }: { open: boolean; onOpenChange: (o: boolean) => void; library: Option[]; onPick: (ids: string[]) => void }) {
  const [q, setQ] = React.useState("");
  const [picked, setPicked] = React.useState<string[]>([]);
  const shown = library.filter((l) => l.label.toLowerCase().includes(q.toLowerCase())).slice(0, 50);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Link resources" description="Pick items from this workspace's library.">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by title" aria-label="Filter resources" autoFocus />
        <ul className="mt-3 max-h-72 space-y-0.5 overflow-y-auto">
          {shown.map((l) => (
            <li key={l.id}>
              <label className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-card-muted">
                <Checkbox checked={picked.includes(l.id)} onCheckedChange={(v) => setPicked((p) => (v ? [...p, l.id] : p.filter((x) => x !== l.id)))} />
                <span className="truncate text-[14px]">{l.label}</span>
              </label>
            </li>
          ))}
          {!shown.length ? <li className="py-6 text-center text-[13px] text-muted">No matching resources.</li> : null}
        </ul>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={!picked.length} onClick={() => { onPick(picked); setPicked([]); }}>Link {picked.length || ""}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function TaskSide({
  workspaceId,
  task,
  canEdit,
  canDelete,
  isReviewer,
  people,
  milestones,
  questions,
}: {
  workspaceId: string;
  task: TaskDetailData;
  canEdit: boolean;
  canDelete: boolean;
  isReviewer: boolean;
  people: PersonOption[];
  milestones: Option[];
  questions: Option[];
}) {
  const router = useRouter();
  const [pending, run] = useRun();
  const [assignOpen, setAssignOpen] = React.useState(false);
  const assigned = people.filter((p) => task.assignees.includes(p.id));

  const field = (key: "priority" | "start_date" | "due_date" | "milestone_id" | "research_question_id", value: string) =>
    run(() => updateTask(workspaceId, task.id, { [key]: value || null } as never));

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-xl border border-line bg-card p-4">
        <Field label="Status" htmlFor="t-status">
          <Select
            id="t-status"
            value={task.status}
            disabled={!canEdit || pending}
            onChange={(e) =>
              run(async () => {
                const r = await moveTask(workspaceId, task.id, e.target.value as TaskStatus);
                if (r.ok && r.data.note) toast.message(r.data.note);
                return r;
              })
            }
          >
            {TASK_STATUS.map((s) => (
              <option key={s.value} value={s.value} disabled={s.value === "completed" && task.requires_approval && !isReviewer}>
                {s.label}{s.value === "completed" && task.requires_approval && !isReviewer ? " (needs approval)" : ""}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Priority" htmlFor="t-priority">
          <Select id="t-priority" value={task.priority} disabled={!canEdit || pending} onChange={(e) => field("priority", e.target.value)}>
            {(Object.keys(TASK_PRIORITY) as TaskPriority[]).map((p) => <option key={p} value={p}>{TASK_PRIORITY[p].label}</option>)}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Start" htmlFor="t-start"><Input id="t-start" type="date" defaultValue={task.start_date ?? ""} disabled={!canEdit} onBlur={(e) => e.target.value !== (task.start_date ?? "") && field("start_date", e.target.value)} /></Field>
          <Field label="Due" htmlFor="t-due"><Input id="t-due" type="date" defaultValue={task.due_date ?? ""} disabled={!canEdit} onBlur={(e) => e.target.value !== (task.due_date ?? "") && field("due_date", e.target.value)} /></Field>
        </div>
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[13px] font-medium text-heading">Assignees</span>
            {canEdit ? <button type="button" className="text-[12.5px] text-primary hover:underline" onClick={() => setAssignOpen((o) => !o)}>{assignOpen ? "Done" : "Change"}</button> : null}
          </div>
          {assignOpen ? (
            <ul className="space-y-0.5">
              {people.map((p) => {
                const on = task.assignees.includes(p.id);
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => run(() => setAssignees(workspaceId, task.id, on ? task.assignees.filter((a) => a !== p.id) : [...task.assignees, p.id]))}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13.5px] hover:bg-card-muted"
                    >
                      <Avatar id={p.id} name={p.name} size={22} />
                      <span className="flex-1">{p.name}</span>
                      {on ? <Check className="size-4 text-primary" /> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : assigned.length ? (
            <ul className="space-y-1.5">
              {assigned.map((p) => (
                <li key={p.id} className="flex items-center gap-2 text-[13.5px]"><Avatar id={p.id} name={p.name} size={22} /> {p.name}</li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-muted">Nobody yet.</p>
          )}
        </div>
        <Field label="Milestone" htmlFor="t-ms">
          <Select id="t-ms" value={task.milestone_id ?? ""} disabled={!canEdit || pending} onChange={(e) => field("milestone_id", e.target.value)}>
            <option value="">None</option>
            {milestones.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </Select>
        </Field>
        <Field label="Research question" htmlFor="t-rq">
          <Select id="t-rq" value={task.research_question_id ?? ""} disabled={!canEdit || pending} onChange={(e) => field("research_question_id", e.target.value)}>
            <option value="">None</option>
            {questions.map((q) => <option key={q.id} value={q.id}>{q.label}</option>)}
          </Select>
        </Field>
        <label className="flex items-start gap-2.5 text-[13px]">
          <Checkbox
            checked={task.requires_approval}
            disabled={!canEdit || pending || task.status === "completed"}
            onCheckedChange={(v) => run(() => updateTask(workspaceId, task.id, { requires_approval: v }))}
            className="mt-0.5"
          />
          <span>Needs supervisor approval</span>
        </label>
      </div>

      {canDelete ? (
        <Button
          variant="danger-ghost"
          size="sm"
          className="w-full"
          disabled={pending}
          onClick={() => {
            if (!confirm("Delete this task and its subtasks?")) return;
            run(async () => {
              const r = await deleteTask(workspaceId, task.id);
              if (r.ok) router.push(`/w/${workspaceId}/tasks`);
              return r;
            }, "Task deleted");
          }}
        >
          {pending ? <Loader2 className="animate-spin" /> : <Trash2 className="size-4" />} Delete task
        </Button>
      ) : null}
    </div>
  );
}

export function CompletionEvidence({ workspaceId, taskId, value, canEdit }: { workspaceId: string; taskId: string; value: string | null; canEdit: boolean }) {
  const [pending, run] = useRun();
  const [text, setText] = React.useState(value ?? "");
  if (!canEdit && !value) return null;
  return (
    <section>
      <h2 className="mb-1 text-[17px] font-semibold">Completion evidence</h2>
      <p className="mb-2 text-[12.5px] text-muted">What shows this is done? A link, a file name, or a short note for the reviewer.</p>
      {canEdit ? (
        <div className="space-y-2">
          <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={5000} aria-label="Completion evidence" />
          <div className="flex justify-end">
            <Button size="sm" variant="secondary" disabled={pending || text === (value ?? "")} onClick={() => run(() => updateTask(workspaceId, taskId, { completion_evidence: text }), "Saved")}>Save</Button>
          </div>
        </div>
      ) : (
        <p className="whitespace-pre-wrap text-[14px]">{value}</p>
      )}
    </section>
  );
}
