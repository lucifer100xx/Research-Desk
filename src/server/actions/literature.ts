"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authed, dbFail, fail, ok, optionalText, parse, requiredText, uuid, type ActionResult } from "@/server/action";
import { LIT_FIELDS } from "@/lib/literature";
import type { Database } from "@/lib/supabase/database.types";

type LitUpdate = Database["public"]["Tables"]["literature_reviews"]["Update"];
type GapUpdate = Database["public"]["Tables"]["research_gaps"]["Update"];

function refresh(workspaceId: string) {
  revalidatePath(`/w/${workspaceId}/literature`, "layout");
  revalidatePath(`/w/${workspaceId}/library`, "layout");
  revalidatePath(`/w/${workspaceId}`);
}

export async function addToReview(workspaceId: string, resourceIds: string[]): Promise<ActionResult<{ added: number; firstId: string | null }>> {
  const p = parse(z.object({ workspaceId: uuid, ids: z.array(uuid).min(1, "Pick at least one source").max(200) }), { workspaceId, ids: resourceIds });
  if (!p.success) return p.result;
  const { supabase } = await authed();
  const { data, error } = await supabase
    .from("literature_reviews")
    .upsert(p.data.ids.map((resource_id) => ({ workspace_id: workspaceId, resource_id })), { onConflict: "resource_id", ignoreDuplicates: true })
    .select("id");
  if (error) return dbFail(error);
  refresh(workspaceId);
  return ok({ added: data?.length ?? 0, firstId: data?.[0]?.id ?? null });
}

const fieldShape = Object.fromEntries(LIT_FIELDS.map((f) => [f.key, optionalText(f.long ? 10000 : 500)])) as Record<(typeof LIT_FIELDS)[number]["key"], ReturnType<typeof optionalText>>;
const entrySchema = z.object({
  ...fieldShape,
  relevance: z.enum(["high", "medium", "low"]).nullable().optional(),
  custom: z.record(z.string(), z.string().trim().max(2000)).optional(),
});
export type EntryInput = z.input<typeof entrySchema>;

export async function updateEntry(workspaceId: string, id: string, input: EntryInput): Promise<ActionResult<{ approvalCleared: boolean }>> {
  const p = parse(entrySchema, input);
  if (!p.success) return p.result;
  const { supabase } = await authed();
  const { data: before } = await supabase.from("literature_reviews").select("approved_at").eq("id", id).eq("workspace_id", workspaceId).maybeSingle();
  if (!before) return fail("This entry no longer exists.");
  const patch: LitUpdate = {};
  for (const [k, v] of Object.entries(p.data)) if (v !== undefined && k !== "custom") (patch as Record<string, unknown>)[k] = v;
  if (p.data.custom) patch.custom = Object.fromEntries(Object.entries(p.data.custom).filter(([, v]) => v));
  const { data, error } = await supabase.from("literature_reviews").update(patch).eq("id", id).eq("workspace_id", workspaceId).select("approved_at");
  if (error) return dbFail(error);
  if (!data?.length) return fail("You don't have permission to edit this entry.");
  refresh(workspaceId);
  return ok({ approvalCleared: !!before.approved_at && !data[0].approved_at });
}

export async function screenEntry(workspaceId: string, id: string, status: "pending" | "included" | "excluded", reason?: string): Promise<ActionResult> {
  const p = parse(
    z.object({ status: z.enum(["pending", "included", "excluded"]), reason: z.string().trim().max(500).optional() }).refine((v) => v.status !== "excluded" || !!v.reason, {
      message: "Give a reason for excluding this source",
      path: ["reason"],
    }),
    { status, reason },
  );
  if (!p.success) return p.result;
  const { supabase } = await authed();
  const { data, error } = await supabase
    .from("literature_reviews")
    .update({ screening_status: p.data.status, exclusion_reason: p.data.status === "excluded" ? p.data.reason! : null })
    .eq("id", id)
    .eq("workspace_id", workspaceId)
    .select("id");
  if (error) return dbFail(error);
  if (!data?.length) return fail("You don't have permission to screen this entry.");
  refresh(workspaceId);
  return ok(null);
}

export async function removeEntry(workspaceId: string, id: string): Promise<ActionResult> {
  const { supabase } = await authed();
  const { error, count } = await supabase.from("literature_reviews").delete({ count: "exact" }).eq("id", id).eq("workspace_id", workspaceId);
  if (error) return dbFail(error);
  if (!count) return fail("Only the person who added this entry or a team leader can remove it.");
  refresh(workspaceId);
  return ok(null);
}

// Custom columns ----------------------------------------------------------------

export async function addColumn(workspaceId: string, label: string): Promise<ActionResult> {
  const p = parse(z.object({ label: requiredText("Column name", 1, 60) }), { label });
  if (!p.success) return p.result;
  const { supabase } = await authed();
  const { data: last } = await supabase.from("literature_columns").select("position").eq("workspace_id", workspaceId).order("position", { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from("literature_columns").insert({ workspace_id: workspaceId, label: p.data.label, position: (last?.position ?? 0) + 1 });
  if (error) return dbFail(error);
  refresh(workspaceId);
  return ok(null);
}

export async function renameColumn(workspaceId: string, id: string, label: string): Promise<ActionResult> {
  const p = parse(z.object({ label: requiredText("Column name", 1, 60) }), { label });
  if (!p.success) return p.result;
  const { supabase } = await authed();
  const { error } = await supabase.from("literature_columns").update({ label: p.data.label }).eq("id", id).eq("workspace_id", workspaceId);
  if (error) return dbFail(error);
  refresh(workspaceId);
  return ok(null);
}

export async function deleteColumn(workspaceId: string, id: string): Promise<ActionResult> {
  const { supabase } = await authed();
  const { error } = await supabase.from("literature_columns").delete().eq("id", id).eq("workspace_id", workspaceId);
  if (error) return dbFail(error);
  // Values stay in each entry's `custom` json; they simply stop being shown.
  refresh(workspaceId);
  return ok(null);
}

// Research gaps -----------------------------------------------------------------

const gapSchema = z.object({
  title: requiredText("Gap", 3, 300),
  description: optionalText(5000),
  research_question_id: uuid.nullable().optional(),
  resource_ids: z.array(uuid).max(50).default([]),
});
export type GapInput = z.input<typeof gapSchema>;

export async function createGap(workspaceId: string, input: GapInput): Promise<ActionResult> {
  const p = parse(gapSchema, input);
  if (!p.success) return p.result;
  const { supabase } = await authed();
  const { error } = await supabase.from("research_gaps").insert({ workspace_id: workspaceId, ...p.data, research_question_id: p.data.research_question_id ?? null });
  if (error) return dbFail(error);
  refresh(workspaceId);
  return ok(null);
}

export async function updateGap(workspaceId: string, id: string, input: Partial<GapInput> & { status?: "open" | "addressed" | "dismissed" }): Promise<ActionResult> {
  const p = parse(gapSchema.partial().extend({ status: z.enum(["open", "addressed", "dismissed"]).optional() }), input);
  if (!p.success) return p.result;
  const patch: GapUpdate = {};
  for (const [k, v] of Object.entries(p.data)) if (k in input && v !== undefined) (patch as Record<string, unknown>)[k] = v;
  const { supabase } = await authed();
  const { data, error } = await supabase.from("research_gaps").update(patch).eq("id", id).eq("workspace_id", workspaceId).select("id");
  if (error) return dbFail(error);
  if (!data?.length) return fail("You don't have permission to change this gap.");
  refresh(workspaceId);
  return ok(null);
}

export async function deleteGap(workspaceId: string, id: string): Promise<ActionResult> {
  const { supabase } = await authed();
  const { error, count } = await supabase.from("research_gaps").delete({ count: "exact" }).eq("id", id).eq("workspace_id", workspaceId);
  if (error) return dbFail(error);
  if (!count) return fail("Only the person who added this gap or a team leader can delete it.");
  refresh(workspaceId);
  return ok(null);
}
