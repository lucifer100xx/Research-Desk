"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authed, dbFail, fail, ok, optionalText, parse, requiredText, uuid, type ActionResult } from "@/server/action";

const confidence = z.enum(["low", "medium", "high"]);
const sourceSchema = z
  .object({
    resource_id: uuid.nullable().optional(),
    note_id: uuid.nullable().optional(),
    kind: z.enum(["supporting", "contradicting"]).default("supporting"),
    page_ref: optionalText(60),
    section: optionalText(200),
    quote: optionalText(2000),
  })
  .refine((s) => !!s.resource_id !== !!s.note_id, "Pick a resource or a note as the source");

function refresh(workspaceId: string, id?: string) {
  revalidatePath(`/w/${workspaceId}/findings`);
  if (id) revalidatePath(`/w/${workspaceId}/findings/${id}`);
  revalidatePath(`/w/${workspaceId}`);
  revalidatePath(`/w/${workspaceId}/library`, "layout");
}

const findingSchema = z.object({
  workspace_id: uuid,
  title: requiredText("Title", 3, 300),
  body: z.string().trim().max(20000).default(""),
  category: optionalText(80),
  confidence: confidence.default("medium"),
  contradictory_evidence: optionalText(5000),
  question_ids: z.array(uuid).max(20).default([]),
  sources: z.array(sourceSchema).max(30).default([]),
  submit: z.boolean().default(false),
});
export type FindingInput = z.input<typeof findingSchema>;

export async function createFinding(input: FindingInput): Promise<ActionResult<{ id: string }>> {
  const p = parse(findingSchema, input);
  if (!p.success) return p.result;
  const d = p.data;
  if (d.submit && d.sources.length === 0) return fail("Add at least one source before sending a finding for review.");
  const { supabase } = await authed();
  const { data, error } = await supabase
    .from("findings")
    .insert({ workspace_id: d.workspace_id, title: d.title, body: d.body, category: d.category, confidence: d.confidence, contradictory_evidence: d.contradictory_evidence })
    .select("id")
    .single();
  if (error) return dbFail(error);
  if (d.question_ids.length) {
    const { error: e } = await supabase.from("finding_questions").insert(d.question_ids.map((question_id) => ({ finding_id: data.id, question_id, workspace_id: d.workspace_id })));
    if (e) return dbFail(e);
  }
  if (d.sources.length) {
    const { error: e } = await supabase.from("finding_sources").insert(
      d.sources.map((s) => ({ ...s, resource_id: s.resource_id ?? null, note_id: s.note_id ?? null, finding_id: data.id, workspace_id: d.workspace_id })),
    );
    if (e) return dbFail(e);
  }
  if (d.submit) {
    const { error: e } = await supabase.rpc("request_review", { p_type: "finding", p_id: data.id, p_note: undefined });
    if (e) return dbFail(e);
  }
  refresh(d.workspace_id, data.id);
  return ok({ id: data.id });
}

export async function updateFinding(
  workspaceId: string,
  id: string,
  input: { title: string; body: string; category?: string | null; confidence: "low" | "medium" | "high"; contradictory_evidence?: string | null; question_ids: string[] },
): Promise<ActionResult> {
  const p = parse(findingSchema.omit({ sources: true, submit: true }), { ...input, workspace_id: workspaceId });
  if (!p.success) return p.result;
  const d = p.data;
  const { supabase } = await authed();
  const { data, error } = await supabase
    .from("findings")
    .update({ title: d.title, body: d.body, category: d.category, confidence: d.confidence, contradictory_evidence: d.contradictory_evidence })
    .eq("id", id)
    .eq("workspace_id", workspaceId)
    .select("id");
  if (error) return dbFail(error);
  if (!data?.length) return fail("Only the contributor or a team leader can edit this finding.");
  const { data: current } = await supabase.from("finding_questions").select("question_id").eq("finding_id", id);
  const have = new Set((current ?? []).map((q) => q.question_id));
  const want = new Set(d.question_ids);
  const remove = [...have].filter((q) => !want.has(q));
  const add = [...want].filter((q) => !have.has(q));
  if (remove.length) await supabase.from("finding_questions").delete().eq("finding_id", id).in("question_id", remove);
  if (add.length) {
    const { error: e } = await supabase.from("finding_questions").insert(add.map((question_id) => ({ finding_id: id, question_id, workspace_id: workspaceId })));
    if (e) return dbFail(e);
  }
  refresh(workspaceId, id);
  return ok(null);
}

export async function addFindingSource(workspaceId: string, findingId: string, source: z.input<typeof sourceSchema>): Promise<ActionResult> {
  const p = parse(sourceSchema, source);
  if (!p.success) return p.result;
  const { supabase } = await authed();
  const { error } = await supabase
    .from("finding_sources")
    .insert({ ...p.data, resource_id: p.data.resource_id ?? null, note_id: p.data.note_id ?? null, finding_id: findingId, workspace_id: workspaceId });
  if (error) return dbFail(error);
  refresh(workspaceId, findingId);
  return ok(null);
}

export async function removeFindingSource(workspaceId: string, findingId: string, sourceId: string): Promise<ActionResult> {
  const { supabase } = await authed();
  const { error } = await supabase.from("finding_sources").delete().eq("id", sourceId).eq("finding_id", findingId);
  if (error) return dbFail(error);
  refresh(workspaceId, findingId);
  return ok(null);
}

export async function deleteFinding(workspaceId: string, id: string): Promise<ActionResult> {
  const { supabase } = await authed();
  const { error, count } = await supabase.from("findings").delete({ count: "exact" }).eq("id", id).eq("workspace_id", workspaceId);
  if (error) return dbFail(error);
  if (!count) return fail("Only drafts can be deleted by their author. Ask a team leader to remove a submitted finding.");
  refresh(workspaceId);
  return ok(null);
}
