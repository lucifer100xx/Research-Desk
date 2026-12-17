"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authed, dbFail, fail, ok, optionalDate, optionalText, parse, requiredText, uuid, type ActionResult } from "@/server/action";

function refresh(w: string) {
  revalidatePath(`/w/${w}/timeline`);
  revalidatePath(`/w/${w}`);
  revalidatePath(`/w/${w}/tasks`);
}

const milestoneSchema = z
  .object({
    title: requiredText("Title", 1, 120),
    description: optionalText(2000),
    start_date: optionalDate,
    due_date: optionalDate,
    weight: z.coerce.number().min(0, "Weight can't be negative").max(100, "Use a weight up to 100"),
  })
  .refine((m) => !m.start_date || !m.due_date || m.start_date <= m.due_date, { message: "The end date is before the start date", path: ["due_date"] });
export type MilestoneInput = z.input<typeof milestoneSchema>;

export async function createMilestone(workspaceId: string, input: MilestoneInput): Promise<ActionResult> {
  const p = parse(milestoneSchema, input);
  if (!p.success) return p.result;
  const { supabase } = await authed();
  const { data: last } = await supabase.from("milestones").select("position").eq("workspace_id", workspaceId).order("position", { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from("milestones").insert({ workspace_id: workspaceId, ...p.data, position: (last?.position ?? 0) + 1 });
  if (error) return dbFail(error);
  refresh(workspaceId);
  return ok(null);
}

export async function updateMilestone(workspaceId: string, id: string, input: MilestoneInput): Promise<ActionResult> {
  const p = parse(milestoneSchema, input);
  if (!p.success) return p.result;
  const { supabase } = await authed();
  const { data, error } = await supabase.from("milestones").update(p.data).eq("id", id).eq("workspace_id", workspaceId).select("id");
  if (error) return dbFail(error);
  if (!data?.length) return fail("Only owners and team leaders can change milestones.");
  refresh(workspaceId);
  return ok(null);
}

export async function setMilestoneDone(workspaceId: string, id: string, done: boolean): Promise<ActionResult> {
  const { supabase } = await authed();
  const { data, error } = await supabase.from("milestones").update({ completed_at: done ? new Date().toISOString() : null }).eq("id", id).eq("workspace_id", workspaceId).select("id");
  if (error) return dbFail(error);
  if (!data?.length) return fail("Only owners and team leaders can change milestones.");
  refresh(workspaceId);
  return ok(null);
}

export async function moveMilestone(workspaceId: string, id: string, direction: "up" | "down"): Promise<ActionResult> {
  const { supabase } = await authed();
  const { data: all, error } = await supabase.from("milestones").select("id, position").eq("workspace_id", workspaceId).order("position");
  if (error) return dbFail(error);
  const list = all ?? [];
  const i = list.findIndex((m) => m.id === id);
  const j = direction === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= list.length) return ok(null);
  [list[i], list[j]] = [list[j], list[i]];
  for (const [k, m] of list.entries()) {
    const { error: e } = await supabase.from("milestones").update({ position: k + 1 }).eq("id", m.id).eq("workspace_id", workspaceId);
    if (e) return dbFail(e);
  }
  refresh(workspaceId);
  return ok(null);
}

export async function deleteMilestone(workspaceId: string, id: string): Promise<ActionResult> {
  const { supabase } = await authed();
  const { error, count } = await supabase.from("milestones").delete({ count: "exact" }).eq("id", id).eq("workspace_id", workspaceId);
  if (error) return dbFail(error);
  if (!count) return fail("Only owners and team leaders can delete milestones.");
  refresh(workspaceId);
  return ok(null);
}

const eventSchema = z
  .object({
    title: requiredText("Title", 1, 200),
    kind: z.enum(["meeting", "deadline", "event"]),
    starts_at: z.string().min(1, "Pick a date and time").refine((v) => !Number.isNaN(Date.parse(v)), "Pick a valid date and time"),
    ends_at: z.string().optional().nullable().transform((v) => (v ? v : null)).refine((v) => v === null || !Number.isNaN(Date.parse(v)), "Pick a valid end time"),
    location: optionalText(300),
    notes: optionalText(4000),
  })
  .refine((e) => !e.ends_at || Date.parse(e.ends_at) >= Date.parse(e.starts_at), { message: "The event ends before it starts", path: ["ends_at"] });
export type EventInput = z.input<typeof eventSchema>;

export async function createEvent(workspaceId: string, input: EventInput): Promise<ActionResult> {
  const p = parse(eventSchema, input);
  if (!p.success) return p.result;
  const d = p.data;
  const { supabase } = await authed();
  const { error } = await supabase.from("events").insert({ workspace_id: workspaceId, ...d, starts_at: new Date(d.starts_at).toISOString(), ends_at: d.ends_at ? new Date(d.ends_at).toISOString() : null });
  if (error) return dbFail(error);
  refresh(workspaceId);
  return ok(null);
}

export async function deleteEvent(workspaceId: string, id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return fail("Unknown event");
  const { supabase } = await authed();
  const { error, count } = await supabase.from("events").delete({ count: "exact" }).eq("id", id).eq("workspace_id", workspaceId);
  if (error) return dbFail(error);
  if (!count) return fail("Only the person who added this event or a team leader can delete it.");
  refresh(workspaceId);
  return ok(null);
}
