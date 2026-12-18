"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authed, dbFail, fail, ok, parse, uuid, type ActionResult } from "@/server/action";

const MAX_CONTENT_BYTES = 900_000;

function refresh(workspaceId: string, noteId?: string) {
  revalidatePath(`/w/${workspaceId}/notes`);
  if (noteId) revalidatePath(`/w/${workspaceId}/notes/${noteId}`);
  revalidatePath(`/w/${workspaceId}`);
}

export async function createNote(input: {
  workspaceId: string;
  title?: string;
  visibility?: "private" | "shared";
  folderId?: string | null;
  resourceId?: string | null;
}): Promise<ActionResult<{ id: string }>> {
  const p = parse(
    z.object({
      workspaceId: uuid,
      title: z.string().trim().max(200).optional(),
      visibility: z.enum(["private", "shared"]).default("shared"),
      folderId: uuid.nullable().optional(),
      resourceId: uuid.nullable().optional(),
    }),
    input,
  );
  if (!p.success) return p.result;
  const { supabase, user } = await authed();
  const { data, error } = await supabase
    .from("notes")
    .insert({
      workspace_id: p.data.workspaceId,
      title: p.data.title || "Untitled note",
      visibility: p.data.visibility,
      folder_id: p.data.folderId ?? null,
      resource_id: p.data.resourceId ?? null,
      author_id: user.id,
    })
    .select("id")
    .single();
  if (error) return dbFail(error);
  refresh(p.data.workspaceId);
  return ok({ id: data.id });
}

export type SaveResult =
  | { status: "saved"; version: number; savedAt: string; epoch: number }
  | {
      status: "conflict";
      version: number;
      title: string;
      content: unknown;
      editedBy: string | null;
      updatedAt: string;
      /** The shared-document state saved with that version, for merging. Null after a restore. */
      ydoc: string | null;
      epoch: number;
    };

/**
 * Saves only if nobody else saved since `baseVersion`. On a clash the caller gets the
 * newer copy. With live co-editing it merges the returned `ydoc` and saves again;
 * without it (or after a restore) the person decides: take theirs, or save again with `force`.
 */
export async function saveNote(
  workspaceId: string,
  id: string,
  input: { title: string; content: unknown; text: string; ydoc?: string | null },
  baseVersion: number,
  force = false,
): Promise<ActionResult<SaveResult>> {
  const p = parse(
    z.object({
      title: z.string().trim().min(1, "Give the note a title").max(200),
      content: z.object({ type: z.literal("doc") }).passthrough(),
      text: z.string().max(400_000),
      ydoc: z.string().max(4_000_000, "This note is too long to save. Split it into smaller notes.").regex(/^[A-Za-z0-9+/=]*$/).nullish(),
      baseVersion: z.number().int().positive(),
    }),
    { ...input, baseVersion },
  );
  if (!p.success) return p.result;
  if (JSON.stringify(p.data.content).length > MAX_CONTENT_BYTES) return fail("This note is too long to save. Split it into smaller notes.");
  const { supabase } = await authed();
  let q = supabase
    .from("notes")
    .update({ title: p.data.title, content: p.data.content as never, content_text: p.data.text, ...(p.data.ydoc ? { ydoc: p.data.ydoc } : {}) })
    .eq("id", id)
    .eq("workspace_id", workspaceId)
    .is("deleted_at", null);
  if (!force) q = q.eq("version", baseVersion);
  const { data, error } = await q.select("version, updated_at, collab_epoch").maybeSingle();
  if (error) return dbFail(error);
  // No revalidation here: autosave fires constantly and a re-render would fight the editor.
  if (data) {
    return ok({ status: "saved", version: data.version, savedAt: data.updated_at, epoch: data.collab_epoch });
  }
  const { data: current } = await supabase
    .from("notes")
    .select("version, title, content, last_edited_by, updated_at, deleted_at, ydoc, collab_epoch")
    .eq("id", id)
    .maybeSingle();
  if (!current) return fail("This note no longer exists or you lost access to it.");
  if (current.deleted_at) return fail("This note was moved to the trash.");
  return ok({
    status: "conflict",
    version: current.version,
    title: current.title,
    content: current.content,
    editedBy: current.last_edited_by,
    updatedAt: current.updated_at,
    ydoc: current.ydoc,
    epoch: current.collab_epoch,
  });
}

export async function updateNoteMeta(
  workspaceId: string,
  id: string,
  input: { visibility?: "private" | "shared"; folderId?: string | null; resourceId?: string | null; pinned?: boolean },
): Promise<ActionResult> {
  const p = parse(
    z.object({
      visibility: z.enum(["private", "shared"]).optional(),
      folderId: uuid.nullable().optional(),
      resourceId: uuid.nullable().optional(),
      pinned: z.boolean().optional(),
    }),
    input,
  );
  if (!p.success) return p.result;
  const patch: { visibility?: string; folder_id?: string | null; resource_id?: string | null; is_pinned?: boolean } = {};
  if (p.data.visibility) patch.visibility = p.data.visibility;
  if ("folderId" in input) patch.folder_id = p.data.folderId ?? null;
  if ("resourceId" in input) patch.resource_id = p.data.resourceId ?? null;
  if (p.data.pinned !== undefined) patch.is_pinned = p.data.pinned;
  const { supabase } = await authed();
  const { error } = await supabase.from("notes").update(patch).eq("id", id).eq("workspace_id", workspaceId);
  if (error) return dbFail(error);
  refresh(workspaceId, id);
  return ok(null);
}

export async function trashNote(workspaceId: string, id: string): Promise<ActionResult> {
  const { supabase } = await authed();
  const { data, error } = await supabase.from("notes").update({ deleted_at: new Date().toISOString() }).eq("id", id).eq("workspace_id", workspaceId).select("id");
  if (error) return dbFail(error);
  if (!data?.length) return fail("You can't delete this note.");
  refresh(workspaceId, id);
  return ok(null);
}

export async function restoreNote(workspaceId: string, id: string): Promise<ActionResult> {
  const { supabase } = await authed();
  const { error } = await supabase.from("notes").update({ deleted_at: null }).eq("id", id).eq("workspace_id", workspaceId);
  if (error) return dbFail(error);
  refresh(workspaceId, id);
  return ok(null);
}

/** Restoring writes the old version as the new content and snapshots what it replaces, so history is never lost. */
export async function restoreNoteVersion(workspaceId: string, noteId: string, versionId: string): Promise<ActionResult> {
  const p = parse(z.object({ noteId: uuid, versionId: uuid }), { noteId, versionId });
  if (!p.success) return p.result;
  const { supabase } = await authed();
  const { error } = await supabase.rpc("restore_note_version", { p_version: versionId });
  if (error) return dbFail(error);
  refresh(workspaceId, noteId);
  return ok(null);
}
