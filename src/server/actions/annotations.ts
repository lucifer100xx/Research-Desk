"use server";

import { z } from "zod";
import { ANNOTATION_COLORS, type Annotation, type AnnotationColor } from "@/lib/annotations";
import { authed, dbFail, fail, ok, parse, uuid, type ActionResult } from "@/server/action";

const unit = z.number().finite().min(0).max(1);
const rect = z.object({ x: unit, y: unit, w: unit, h: unit });

export async function listAnnotations(fileId: string): Promise<ActionResult<Annotation[]>> {
  const p = parse(uuid, fileId);
  if (!p.success) return p.result;
  const { supabase } = await authed();
  const { data, error } = await supabase
    .from("pdf_annotations")
    .select("id, page, quote, rects, color, note, visibility, author_id, created_at, author:profiles!pdf_annotations_author_id_fkey(full_name)")
    .eq("file_id", p.data)
    .order("page")
    .order("created_at");
  if (error) return dbFail(error);
  return ok(
    (data ?? []).map(({ author, ...a }) => ({
      ...a,
      rects: Array.isArray(a.rects) ? (a.rects as Annotation["rects"]) : [],
      color: a.color as AnnotationColor,
      visibility: a.visibility as Annotation["visibility"],
      author_name: author?.full_name || null,
    })),
  );
}

export async function createAnnotation(input: {
  fileId: string;
  page: number;
  quote: string;
  rects: { x: number; y: number; w: number; h: number }[];
  color: AnnotationColor;
  note?: string | null;
  visibility: "shared" | "private";
}): Promise<ActionResult<{ id: string }>> {
  const p = parse(
    z.object({
      fileId: uuid,
      page: z.number().int().min(1).max(100000),
      quote: z.string().trim().max(2000),
      rects: z.array(rect).min(1, "Select some text to highlight").max(200),
      color: z.enum(ANNOTATION_COLORS),
      note: z.string().trim().max(2000, "Keep the note under 2,000 characters").nullish(),
      visibility: z.enum(["shared", "private"]),
    }),
    input,
  );
  if (!p.success) return p.result;
  const { supabase, user } = await authed();
  // workspace_id and resource_id are overwritten from the file by a trigger;
  // these placeholders only satisfy the column types.
  const { data: file } = await supabase.from("resource_files").select("workspace_id, resource_id").eq("id", p.data.fileId).maybeSingle();
  if (!file) return fail("That file isn't available.");
  const { data, error } = await supabase
    .from("pdf_annotations")
    .insert({
      file_id: p.data.fileId,
      workspace_id: file.workspace_id,
      resource_id: file.resource_id,
      page: p.data.page,
      quote: p.data.quote,
      rects: p.data.rects,
      color: p.data.color,
      note: p.data.note || null,
      visibility: p.data.visibility,
      author_id: user.id,
    })
    .select("id")
    .single();
  if (error) return dbFail(error);
  return ok({ id: data.id });
}

export async function updateAnnotation(input: {
  id: string;
  note?: string | null;
  color?: AnnotationColor;
  visibility?: "shared" | "private";
}): Promise<ActionResult> {
  const p = parse(
    z.object({
      id: uuid,
      note: z.string().trim().max(2000, "Keep the note under 2,000 characters").nullish(),
      color: z.enum(ANNOTATION_COLORS).optional(),
      visibility: z.enum(["shared", "private"]).optional(),
    }),
    input,
  );
  if (!p.success) return p.result;
  const { supabase } = await authed();
  const patch: { note?: string | null; color?: string; visibility?: string } = {};
  if (p.data.note !== undefined) patch.note = p.data.note || null;
  if (p.data.color) patch.color = p.data.color;
  if (p.data.visibility) patch.visibility = p.data.visibility;
  const { data, error } = await supabase.from("pdf_annotations").update(patch).eq("id", p.data.id).select("id");
  if (error) return dbFail(error);
  if (!data?.length) return fail("You can only change your own annotations.");
  return ok(null);
}

export async function deleteAnnotation(id: string): Promise<ActionResult> {
  const p = parse(uuid, id);
  if (!p.success) return p.result;
  const { supabase } = await authed();
  const { data, error } = await supabase.from("pdf_annotations").delete().eq("id", p.data).select("id");
  if (error) return dbFail(error);
  if (!data?.length) return fail("That annotation was already removed, or isn't yours to remove.");
  return ok(null);
}
