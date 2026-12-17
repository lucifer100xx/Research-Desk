"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authed, dbFail, fail, ok, optionalDate, optionalText, parse, requiredText, uuid, type ActionResult } from "@/server/action";

const status = z.enum(["todo", "in_progress", "in_review", "completed"]);
const priority = z.enum(["low", "medium", "high", "urgent"]);

function refresh(workspaceId: string, taskId?: string) {
  revalidatePath(`/w/${workspaceId}/tasks`);
  if (taskId) revalidatePath(`/w/${workspaceId}/tasks/${taskId}`);
  revalidatePath(`/w/${workspaceId}`);
}

const taskSchema = z.object({
  workspace_id: uuid,
  title: requiredText("Title", 1, 300),
  description: optionalText(10000),
  status: status.default("todo"),
  priority: priority.default("medium"),
  start_date: optionalDate,
  due_date: optionalDate,
  research_question_id: uuid.nullable().optional(),
  milestone_id: uuid.nullable().optional(),
  parent_id: uuid.nullable().optional(),
  requires_approval: z.boolean().default(false),
  assignees: z.array(uuid).max(20).default([]),
  resource_ids: z.array(uuid).max(50).default([]),
});
export type TaskInput = z.input<typeof taskSchema>;

export async function createTask(input: TaskInput): Promise<ActionResult<{ id: string }>> {
  const p = parse(taskSchema, input);
  if (!p.success) return p.result;
  const { supabase } = await authed();
  const d = p.data;
  if (d.start_date && d.due_date && d.due_date < d.start_date) return fail("The due date is before the start date.", { due_date: ["Must be on or after the start date"] });
  if (d.parent_id) {
    const { data: parent } = await supabase.from("tasks").select("workspace_id").eq("id", d.parent_id).maybeSingle();
    if (parent?.workspace_id !== d.workspace_id) return fail("The parent task is not in this workspace.");
  }
  // New cards go to the bottom of their column.
  const { data: last } = await supabase
    .from("tasks")
    .select("position")
    .eq("workspace_id", d.workspace_id)
    .eq("status", d.status)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { data, error } = await supabase
    .from("tasks")
    .insert({
      workspace_id: d.workspace_id,
      title: d.title,
      description: d.description,
      status: d.status === "completed" ? "todo" : d.status,
      priority: d.priority,
      start_date: d.start_date,
      due_date: d.due_date,
      research_question_id: d.research_question_id ?? null,
      milestone_id: d.milestone_id ?? null,
      parent_id: d.parent_id ?? null,
      requires_approval: d.requires_approval,
      position: (last?.position ?? 0) + 1024,
    })
    .select("id")
    .single();
  if (error) return dbFail(error);
  if (d.assignees.length) {
    const { error: aErr } = await supabase.from("task_assignees").insert(d.assignees.map((user_id) => ({ task_id: data.id, user_id, workspace_id: d.workspace_id })));
    if (aErr) return dbFail(aErr);
  }
  if (d.resource_ids.length) {
    const { error: rErr } = await supabase.from("task_resources").insert(d.resource_ids.map((resource_id) => ({ task_id: data.id, resource_id, workspace_id: d.workspace_id })));
    if (rErr) return dbFail(rErr);
  }
  refresh(d.workspace_id, d.parent_id ?? undefined);
  return ok({ id: data.id });
}

const updateSchema = z.object({
  title: requiredText("Title", 1, 300).optional(),
  description: optionalText(10000),
  priority: priority.optional(),
  start_date: optionalDate,
  due_date: optionalDate,
  research_question_id: uuid.nullable().optional(),
  milestone_id: uuid.nullable().optional(),
  requires_approval: z.boolean().optional(),
  completion_evidence: optionalText(5000),
});

export async function updateTask(workspaceId: string, id: string, input: z.input<typeof updateSchema>): Promise<ActionResult> {
  const p = parse(updateSchema.partial(), input);
  if (!p.success) return p.result;
  const { supabase } = await authed();
  // Only send keys the caller actually provided, so partial edits don't wipe other fields.
  const provided = new Set(Object.keys(input));
  const patch = Object.fromEntries(Object.entries(p.data).filter(([k]) => provided.has(k))) as Partial<z.output<typeof updateSchema>>;
  const { error } = await supabase.from("tasks").update(patch).eq("id", id).eq("workspace_id", workspaceId);
  if (error) return dbFail(error);
  refresh(workspaceId, id);
  return ok(null);
}

/**
 * Moves a card to a column and position. Completing a task that needs approval
 * is turned into a review request instead, so nobody signs off their own work.
 */
export async function moveTask(
  workspaceId: string,
  id: string,
  to: z.infer<typeof status>,
  position?: number,
): Promise<ActionResult<{ status: string; note?: string }>> {
  const p = parse(z.object({ id: uuid, to: status, position: z.number().finite().optional() }), { id, to, position });
  if (!p.success) return p.result;
  const { supabase, user } = await authed();
  const { data: task } = await supabase.from("tasks").select("status, requires_approval, workspace_id").eq("id", id).maybeSingle();
  if (!task || task.workspace_id !== workspaceId) return fail("Task not found.");

  if (to === "completed" && task.requires_approval) {
    const { data: me } = await supabase.from("workspace_members").select("role").eq("workspace_id", workspaceId).eq("user_id", user.id).maybeSingle();
    const reviewer = me?.role === "owner" || me?.role === "team_leader" || me?.role === "supervisor";
    if (reviewer) {
      // Approving through the review RPC records who signed off and enforces the self-review rule.
      const { error } = await supabase.rpc("submit_review", { p_type: "task", p_id: id, p_action: "approved", p_comment: undefined, p_checks: {} as never });
      if (error) return dbFail(error);
      refresh(workspaceId, id);
      return ok({ status: "completed", note: "Approved and marked complete." });
    }
    if (task.status === "in_review") return ok({ status: "in_review", note: "Waiting for a reviewer to approve it." });
    const { error } = await supabase.rpc("request_review", { p_type: "task", p_id: id, p_note: undefined });
    if (error) return dbFail(error);
    refresh(workspaceId, id);
    return ok({ status: "in_review", note: "This task needs approval, so it was sent for review." });
  }
  const patch: { status: typeof to; position?: number } = { status: to };
  if (position !== undefined) patch.position = position;
  const { error } = await supabase.from("tasks").update(patch).eq("id", id);
  if (error) return dbFail(error);
  refresh(workspaceId, id);
  return ok({ status: to });
}

export async function deleteTask(workspaceId: string, id: string): Promise<ActionResult> {
  const { supabase } = await authed();
  const { error, count } = await supabase.from("tasks").delete({ count: "exact" }).eq("id", id).eq("workspace_id", workspaceId);
  if (error) return dbFail(error);
  if (!count) return fail("Only the task's creator or a team leader can delete it.");
  refresh(workspaceId);
  return ok(null);
}

export async function setAssignees(workspaceId: string, taskId: string, userIds: string[]): Promise<ActionResult> {
  const p = parse(z.array(uuid).max(20), userIds);
  if (!p.success) return p.result;
  const { supabase } = await authed();
  const { data: current } = await supabase.from("task_assignees").select("user_id").eq("task_id", taskId);
  const have = new Set((current ?? []).map((a) => a.user_id));
  const want = new Set(p.data);
  const add = [...want].filter((u) => !have.has(u));
  const remove = [...have].filter((u) => !want.has(u));
  if (remove.length) {
    const { error } = await supabase.from("task_assignees").delete().eq("task_id", taskId).in("user_id", remove);
    if (error) return dbFail(error);
  }
  if (add.length) {
    const { error } = await supabase.from("task_assignees").insert(add.map((user_id) => ({ task_id: taskId, user_id, workspace_id: workspaceId })));
    if (error) return dbFail(error);
  }
  refresh(workspaceId, taskId);
  return ok(null);
}

export async function addChecklistItem(workspaceId: string, taskId: string, label: string): Promise<ActionResult> {
  const p = parse(requiredText("Item", 1, 300), label);
  if (!p.success) return p.result;
  const { supabase } = await authed();
  const { count } = await supabase.from("task_checklist_items").select("id", { count: "exact", head: true }).eq("task_id", taskId);
  const { error } = await supabase.from("task_checklist_items").insert({ workspace_id: workspaceId, task_id: taskId, label: p.data, position: count ?? 0 });
  if (error) return dbFail(error);
  refresh(workspaceId, taskId);
  return ok(null);
}

export async function toggleChecklistItem(workspaceId: string, taskId: string, itemId: string, done: boolean): Promise<ActionResult> {
  const { supabase } = await authed();
  const { error } = await supabase.from("task_checklist_items").update({ done }).eq("id", itemId).eq("task_id", taskId);
  if (error) return dbFail(error);
  refresh(workspaceId, taskId);
  return ok(null);
}

export async function deleteChecklistItem(workspaceId: string, taskId: string, itemId: string): Promise<ActionResult> {
  const { supabase } = await authed();
  const { error } = await supabase.from("task_checklist_items").delete().eq("id", itemId).eq("task_id", taskId);
  if (error) return dbFail(error);
  refresh(workspaceId, taskId);
  return ok(null);
}

export async function linkResources(workspaceId: string, taskId: string, resourceIds: string[]): Promise<ActionResult> {
  const p = parse(z.array(uuid).min(1).max(50), resourceIds);
  if (!p.success) return p.result;
  const { supabase } = await authed();
  const { error } = await supabase
    .from("task_resources")
    .upsert(p.data.map((resource_id) => ({ task_id: taskId, resource_id, workspace_id: workspaceId })), { ignoreDuplicates: true });
  if (error) return dbFail(error);
  refresh(workspaceId, taskId);
  return ok(null);
}

export async function unlinkResource(workspaceId: string, taskId: string, resourceId: string): Promise<ActionResult> {
  const { supabase } = await authed();
  const { error } = await supabase.from("task_resources").delete().eq("task_id", taskId).eq("resource_id", resourceId);
  if (error) return dbFail(error);
  refresh(workspaceId, taskId);
  return ok(null);
}

export async function setDependency(workspaceId: string, taskId: string, dependsOn: string, on: boolean): Promise<ActionResult> {
  const p = parse(z.object({ a: uuid, b: uuid }).refine((v) => v.a !== v.b, "A task can't depend on itself"), { a: taskId, b: dependsOn });
  if (!p.success) return p.result;
  const { supabase } = await authed();
  const { error } = on
    ? await supabase.from("task_dependencies").upsert({ task_id: taskId, depends_on_id: dependsOn, workspace_id: workspaceId }, { ignoreDuplicates: true })
    : await supabase.from("task_dependencies").delete().eq("task_id", taskId).eq("depends_on_id", dependsOn);
  if (error) return dbFail(error);
  refresh(workspaceId, taskId);
  return ok(null);
}
