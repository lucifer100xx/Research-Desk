"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authed, dbFail, ok, parse, uuid, type ActionResult } from "@/server/action";

const targets = ["resource", "finding", "literature_review", "task"] as const;
type Target = (typeof targets)[number];

function revalidateTarget(workspaceId: string, type: Target, id: string) {
  const base = `/w/${workspaceId}`;
  if (type === "resource") revalidatePath(`${base}/library`, "layout");
  if (type === "finding") revalidatePath(`${base}/findings`, "layout");
  if (type === "literature_review") revalidatePath(`${base}/literature`, "layout");
  if (type === "task") revalidatePath(`${base}/tasks`);
  revalidatePath(base);
  void id;
}

export async function requestReview(workspaceId: string, type: Target, id: string, note?: string): Promise<ActionResult<string>> {
  const p = parse(z.object({ type: z.enum(targets), id: uuid, note: z.string().max(2000).optional() }), { type, id, note });
  if (!p.success) return p.result;
  const { supabase } = await authed();
  const { data, error } = await supabase.rpc("request_review", { p_type: type, p_id: id, p_note: note ?? undefined });
  if (error) return dbFail(error);
  revalidateTarget(workspaceId, type, id);
  return ok(data);
}

export async function submitReview(
  workspaceId: string,
  type: Target,
  id: string,
  action: "started" | "approved" | "changes_requested" | "rejected" | "comment",
  comment?: string,
  checks?: { credibility?: boolean; reference?: boolean },
): Promise<ActionResult<string>> {
  const p = parse(
    z.object({
      type: z.enum(targets),
      id: uuid,
      action: z.enum(["started", "approved", "changes_requested", "rejected", "comment"]),
      comment: z.string().max(4000).optional(),
    }),
    { type, id, action, comment },
  );
  if (!p.success) return p.result;
  const { supabase } = await authed();
  const { data, error } = await supabase.rpc("submit_review", {
    p_type: type,
    p_id: id,
    p_action: action,
    p_comment: comment ?? undefined,
    p_checks: (checks ?? {}) as never,
  });
  if (error) return dbFail(error);
  revalidateTarget(workspaceId, type, id);
  return ok(data);
}
