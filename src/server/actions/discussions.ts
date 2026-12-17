"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authed, dbFail, fail, ok, optionalText, parse, requiredText, uuid, type ActionResult } from "@/server/action";
import { extractMentions } from "@/lib/mentions";

const path = (w: string) => `/w/${w}/discussions`;

export async function createChannel(workspaceId: string, input: { name: string; topic?: string }): Promise<ActionResult<{ id: string }>> {
  const p = parse(z.object({ name: requiredText("Channel name", 1, 60), topic: optionalText(300) }), input);
  if (!p.success) return p.result;
  const { supabase } = await authed();
  const { data, error } = await supabase.from("channels").insert({ workspace_id: workspaceId, name: p.data.name, topic: p.data.topic, kind: "topic" }).select("id").single();
  if (error) return error.code === "23505" ? fail("A channel with that name already exists.") : dbFail(error);
  revalidatePath(path(workspaceId));
  return ok({ id: data.id });
}

export async function setChannelArchived(workspaceId: string, id: string, archived: boolean): Promise<ActionResult> {
  const { supabase } = await authed();
  const { data, error } = await supabase.from("channels").update({ archived_at: archived ? new Date().toISOString() : null }).eq("id", id).eq("workspace_id", workspaceId).select("id");
  if (error) return dbFail(error);
  if (!data?.length) return fail("Only owners and team leaders can archive channels.");
  revalidatePath(path(workspaceId));
  return ok(null);
}

const messageSchema = z.object({
  channel_id: uuid,
  parent_id: uuid.nullable().optional(),
  body: z.string().trim().min(1, "Write a message").max(8000, "Keep messages under 8,000 characters"),
  resource_id: uuid.nullable().optional(),
});

export async function postMessage(workspaceId: string, input: z.input<typeof messageSchema>): Promise<ActionResult<{ id: string }>> {
  const p = parse(messageSchema, input);
  if (!p.success) return p.result;
  const { supabase, user } = await authed();
  const d = p.data;
  if (d.parent_id) {
    const { data: parent } = await supabase.from("messages").select("channel_id, parent_id").eq("id", d.parent_id).maybeSingle();
    if (!parent || parent.channel_id !== d.channel_id) return fail("That thread no longer exists.");
    if (parent.parent_id) return fail("Reply to the thread's first message.");
  }
  if (d.resource_id) {
    const { data: r } = await supabase.from("resources").select("id").eq("id", d.resource_id).eq("workspace_id", workspaceId).maybeSingle();
    if (!r) return fail("That source isn't in this workspace.");
  }
  const { data, error } = await supabase
    .from("messages")
    .insert({ workspace_id: workspaceId, channel_id: d.channel_id, parent_id: d.parent_id ?? null, body: d.body, resource_id: d.resource_id ?? null, author_id: user.id, mentions: extractMentions(d.body) })
    .select("id")
    .single();
  if (error) return dbFail(error);
  return ok({ id: data.id });
}

export async function editMessage(workspaceId: string, id: string, body: string): Promise<ActionResult> {
  const p = parse(z.object({ body: z.string().trim().min(1, "Write a message").max(8000) }), { body });
  if (!p.success) return p.result;
  const { supabase } = await authed();
  const { data, error } = await supabase.from("messages").update({ body: p.data.body, mentions: extractMentions(p.data.body) }).eq("id", id).eq("workspace_id", workspaceId).select("id");
  if (error) return dbFail(error);
  if (!data?.length) return fail("You can only edit your own messages.");
  return ok(null);
}

export async function deleteMessage(workspaceId: string, id: string): Promise<ActionResult> {
  const { supabase } = await authed();
  // Soft delete keeps thread structure; the body is cleared so nothing lingers.
  const { data, error } = await supabase.from("messages").update({ deleted_at: new Date().toISOString(), body: "(deleted)", mentions: [], resource_id: null, is_pinned: false, is_decision: false }).eq("id", id).eq("workspace_id", workspaceId).select("id");
  if (error) return dbFail(error);
  if (!data?.length) return fail("You can only delete your own messages.");
  return ok(null);
}

export async function flagMessage(workspaceId: string, id: string, flag: "is_pinned" | "is_decision", value: boolean): Promise<ActionResult> {
  if (flag !== "is_pinned" && flag !== "is_decision") return fail("Unknown flag");
  const { supabase } = await authed();
  const { data, error } = await supabase.from("messages").update(flag === "is_pinned" ? { is_pinned: value } : { is_decision: value }).eq("id", id).eq("workspace_id", workspaceId).is("deleted_at", null).select("id");
  if (error) return dbFail(error);
  if (!data?.length) return fail("Only the author or a team leader can do that.");
  return ok(null);
}
