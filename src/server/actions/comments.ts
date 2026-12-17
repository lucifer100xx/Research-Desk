"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { extractMentions } from "@/lib/mentions";
import { authed, dbFail, ok, parse, uuid, type ActionResult } from "@/server/action";

const targetTypes = ["resource", "finding", "task", "note", "literature_review"] as const;

export async function addComment(input: {
  workspaceId: string;
  targetType: (typeof targetTypes)[number];
  targetId: string;
  body: string;
  parentId?: string | null;
  isFeedback?: boolean;
  path: string;
}): Promise<ActionResult> {
  const p = parse(
    z.object({
      workspaceId: uuid,
      targetType: z.enum(targetTypes),
      targetId: uuid,
      body: z.string().trim().min(1, "Write something first").max(5000),
      parentId: uuid.nullable().optional(),
      isFeedback: z.boolean().optional(),
      path: z.string().startsWith("/w/"),
    }),
    input,
  );
  if (!p.success) return p.result;
  const { supabase, user } = await authed();
  const { error } = await supabase.from("comments").insert({
    workspace_id: p.data.workspaceId,
    target_type: p.data.targetType,
    target_id: p.data.targetId,
    parent_id: p.data.parentId ?? null,
    body: p.data.body,
    mentions: extractMentions(p.data.body),
    is_feedback: !!p.data.isFeedback,
    author_id: user.id,
  });
  if (error) return dbFail(error);
  revalidatePath(p.data.path);
  return ok(null);
}

export async function deleteComment(id: string, path: string): Promise<ActionResult> {
  const { supabase } = await authed();
  const { error } = await supabase.from("comments").update({ deleted_at: new Date().toISOString() }).eq("id", id);
  if (error) return dbFail(error);
  revalidatePath(path);
  return ok(null);
}
