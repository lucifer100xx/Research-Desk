"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authed, dbFail, fail, ok, optionalText, parse, requiredText, uuid, type ActionResult } from "@/server/action";
import { normalizeDoi, normalizeUrl, isSafeHttpUrl } from "@/lib/normalize";

const resourceTypes = [
  "paper", "pdf", "journal_article", "website", "book", "report", "dataset", "spreadsheet",
  "document", "image", "video", "audio", "code", "note", "other",
] as const;

const author = z.object({
  given: z.string().trim().max(120).optional(),
  family: z.string().trim().max(120).optional(),
  literal: z.string().trim().max(240).optional(),
});

const resourceSchema = z.object({
  workspace_id: uuid,
  type: z.enum(resourceTypes),
  title: requiredText("Title", 1, 500),
  description: optionalText(4000),
  authors: z.array(author).max(100).default([]),
  year: z
    .union([z.number(), z.string()])
    .optional()
    .nullable()
    .transform((v) => (v === "" || v == null ? null : Number(v)))
    .refine((v) => v === null || (Number.isInteger(v) && v >= 1000 && v <= 2200), "Enter a four-digit year"),
  journal: optionalText(300),
  publisher: optionalText(300),
  volume: optionalText(40),
  issue: optionalText(40),
  pages: optionalText(40),
  doi: optionalText(300),
  url: optionalText(2000).refine((v) => v === null || isSafeHttpUrl(v), "Enter a full link starting with http:// or https://"),
  abstract: optionalText(20000),
  summary: optionalText(10000),
  key_findings: z.array(z.string().trim().min(1).max(1000)).max(30).default([]),
  relevance: z.string().trim().min(10, "Say in a sentence why this matters to your research").max(4000),
  collection_reason: optionalText(4000),
  methodology: optionalText(4000),
  limitations: optionalText(4000),
  page_references: optionalText(1000),
  folder_id: uuid.optional().nullable().or(z.literal("").transform(() => null)),
  research_question_id: uuid.optional().nullable().or(z.literal("").transform(() => null)),
  metadata_source: z.enum(["manual", "crossref", "openalex", "bibtex", "ris"]).default("manual"),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export type ResourceInput = z.input<typeof resourceSchema>;

export type Duplicate = { id: string; title: string; reason: "doi" | "url" | "file" | "title"; contributor: string | null; deleted: boolean };

async function findDuplicates(
  supabase: Awaited<ReturnType<typeof authed>>["supabase"],
  workspaceId: string,
  { doi, url, hashes, title, excludeId }: { doi: string | null; url: string | null; hashes: string[]; title: string; excludeId?: string },
): Promise<Duplicate[]> {
  const found = new Map<string, Duplicate>();
  const add = (rows: { id: string; title: string; deleted_at: string | null; contributor: { full_name: string } | null }[] | null, reason: Duplicate["reason"]) =>
    (rows ?? []).forEach((r) => {
      if (r.id !== excludeId && !found.has(r.id))
        found.set(r.id, { id: r.id, title: r.title, reason, contributor: r.contributor?.full_name ?? null, deleted: !!r.deleted_at });
    });
  const sel = "id, title, deleted_at, contributor:profiles!resources_contributor_id_fkey(full_name)";
  if (doi) add((await supabase.from("resources").select(sel).eq("workspace_id", workspaceId).eq("doi_normalized", doi).limit(5)).data, "doi");
  if (url) add((await supabase.from("resources").select(sel).eq("workspace_id", workspaceId).eq("url_normalized", url).limit(5)).data, "url");
  if (hashes.length) {
    const { data: files } = await supabase.from("resource_files").select("resource_id").eq("workspace_id", workspaceId).in("sha256", hashes);
    const ids = [...new Set((files ?? []).map((f) => f.resource_id))];
    if (ids.length) add((await supabase.from("resources").select(sel).in("id", ids)).data, "file");
  }
  if (!found.size && title.length > 12) {
    add((await supabase.from("resources").select(sel).eq("workspace_id", workspaceId).ilike("title", title.replace(/[%_]/g, "")).limit(3)).data, "title");
  }
  return [...found.values()];
}

async function syncTags(supabase: Awaited<ReturnType<typeof authed>>["supabase"], workspaceId: string, resourceId: string, names: string[]) {
  const wanted = [...new Map(names.map((n) => [n.toLowerCase(), n])).values()];
  const { data: existing } = await supabase.from("tags").select("id, name").eq("workspace_id", workspaceId);
  const byName = new Map((existing ?? []).map((t) => [t.name.toLowerCase(), t.id]));
  const missing = wanted.filter((n) => !byName.has(n.toLowerCase()));
  if (missing.length) {
    const { data: created } = await supabase.from("tags").insert(missing.map((name) => ({ workspace_id: workspaceId, name }))).select("id, name");
    (created ?? []).forEach((t) => byName.set(t.name.toLowerCase(), t.id));
  }
  const ids = wanted.map((n) => byName.get(n.toLowerCase())).filter((x): x is string => !!x);
  await supabase.from("resource_tags").delete().eq("resource_id", resourceId).not("tag_id", "in", `(${ids.length ? ids.join(",") : "00000000-0000-0000-0000-000000000000"})`);
  if (ids.length) {
    await supabase.from("resource_tags").upsert(ids.map((tag_id) => ({ resource_id: resourceId, tag_id, workspace_id: workspaceId })), { ignoreDuplicates: true });
  }
}

function paths(workspaceId: string, id?: string) {
  revalidatePath(`/w/${workspaceId}/library`);
  if (id) revalidatePath(`/w/${workspaceId}/library/${id}`);
  revalidatePath(`/w/${workspaceId}`);
}

export async function checkDuplicates(input: { workspace_id: string; doi?: string | null; url?: string | null; hashes?: string[]; title?: string; exclude?: string }) {
  const { supabase } = await authed();
  return findDuplicates(supabase, input.workspace_id, {
    doi: normalizeDoi(input.doi),
    url: normalizeUrl(input.url),
    hashes: (input.hashes ?? []).filter((h) => /^[0-9a-f]{64}$/.test(h)),
    title: (input.title ?? "").trim(),
    excludeId: input.exclude,
  });
}

export async function createResource(
  input: ResourceInput,
  opts: { fileHashes?: string[]; allowDuplicate?: boolean } = {},
): Promise<ActionResult<{ id: string; duplicates?: Duplicate[] }>> {
  const p = parse(resourceSchema, input);
  if (!p.success) return p.result;
  const { tags, ...data } = p.data;
  const { supabase } = await authed();
  const doi_normalized = normalizeDoi(data.doi);
  const url_normalized = normalizeUrl(data.url);

  if (!opts.allowDuplicate) {
    const duplicates = await findDuplicates(supabase, data.workspace_id, {
      doi: doi_normalized,
      url: url_normalized,
      hashes: (opts.fileHashes ?? []).filter((h) => /^[0-9a-f]{64}$/.test(h)),
      title: data.title,
    });
    if (duplicates.length) return ok({ id: "", duplicates });
  }

  const { data: row, error } = await supabase
    .from("resources")
    .insert({ ...data, doi: doi_normalized ?? data.doi, doi_normalized, url_normalized, metadata: (data.metadata ?? {}) as never })
    .select("id")
    .single();
  if (error) return dbFail(error);
  if (tags.length) await syncTags(supabase, data.workspace_id, row.id, tags);
  paths(data.workspace_id);
  return ok({ id: row.id });
}

export async function updateResource(id: string, input: ResourceInput): Promise<ActionResult<{ id: string }>> {
  const p = parse(resourceSchema, input);
  if (!p.success) return p.result;
  const { tags, workspace_id, ...data } = p.data;
  const { supabase } = await authed();
  const doi_normalized = normalizeDoi(data.doi);
  const { data: updated, error } = await supabase
    .from("resources")
    .update({ ...data, doi: doi_normalized ?? data.doi, doi_normalized, url_normalized: normalizeUrl(data.url), metadata: (data.metadata ?? {}) as never })
    .eq("id", id)
    .eq("workspace_id", workspace_id)
    .select("id");
  if (error) return dbFail(error);
  if (!updated?.length) return fail("You can only edit resources you collected, unless you lead this workspace.");
  await syncTags(supabase, workspace_id, id, tags);
  paths(workspace_id, id);
  return ok({ id });
}

export async function registerFiles(
  workspaceId: string,
  resourceId: string,
  files: { storage_path: string; file_name: string; mime_type: string | null; size_bytes: number; sha256: string | null }[],
): Promise<ActionResult> {
  const p = parse(
    z.array(
      z.object({
        storage_path: z.string().refine((s) => s.startsWith(`${workspaceId}/${resourceId}/`), "Invalid file path"),
        file_name: z.string().min(1).max(255),
        mime_type: z.string().max(200).nullable(),
        size_bytes: z.number().int().min(0),
        sha256: z.string().regex(/^[0-9a-f]{64}$/).nullable(),
      }),
    ).max(20),
    files,
  );
  if (!p.success) return p.result;
  const { supabase } = await authed();
  const { error } = await supabase
    .from("resource_files")
    .insert(p.data.map((f) => ({ ...f, workspace_id: workspaceId, resource_id: resourceId })));
  if (error) return dbFail(error);
  paths(workspaceId, resourceId);
  return ok(null);
}

export async function deleteFile(workspaceId: string, fileId: string): Promise<ActionResult> {
  const { supabase } = await authed();
  const { data: file } = await supabase.from("resource_files").select("storage_path, resource_id").eq("id", fileId).single();
  if (!file) return fail("File not found.");
  const { error } = await supabase.from("resource_files").delete().eq("id", fileId);
  if (error) return dbFail(error);
  await supabase.storage.from("resource-files").remove([file.storage_path]);
  paths(workspaceId, file.resource_id);
  return ok(null);
}

export async function trashResources(workspaceId: string, ids: string[]): Promise<ActionResult<{ count: number }>> {
  const p = parse(z.array(uuid).min(1).max(200), ids);
  if (!p.success) return p.result;
  const { supabase, user } = await authed();
  const { data, error } = await supabase
    .from("resources")
    .update({ deleted_at: new Date().toISOString(), deleted_by: user.id, is_pinned: false })
    .eq("workspace_id", workspaceId)
    .in("id", p.data)
    .is("deleted_at", null)
    .select("id");
  if (error) return dbFail(error);
  paths(workspaceId);
  if ((data?.length ?? 0) < p.data.length) {
    return fail(`Moved ${data?.length ?? 0} of ${p.data.length} to trash. You can only remove resources you collected.`);
  }
  return ok({ count: data?.length ?? 0 });
}

export async function restoreResources(workspaceId: string, ids: string[]): Promise<ActionResult> {
  const { supabase } = await authed();
  const { error } = await supabase.from("resources").update({ deleted_at: null, deleted_by: null }).eq("workspace_id", workspaceId).in("id", ids);
  if (error) return dbFail(error);
  paths(workspaceId);
  return ok(null);
}

export async function deleteResourcesForever(workspaceId: string, ids: string[]): Promise<ActionResult> {
  const { supabase } = await authed();
  const { data: files } = await supabase.from("resource_files").select("storage_path").in("resource_id", ids);
  const { data, error } = await supabase.from("resources").delete().eq("workspace_id", workspaceId).in("id", ids).not("deleted_at", "is", null).select("id");
  if (error) return dbFail(error);
  if (!data?.length) return fail("Only team leaders can permanently delete resources from the trash.");
  if (files?.length) await supabase.storage.from("resource-files").remove(files.map((f) => f.storage_path));
  paths(workspaceId);
  return ok(null);
}

export async function setArchived(workspaceId: string, ids: string[], archived: boolean): Promise<ActionResult> {
  const { supabase } = await authed();
  const { error } = await supabase.from("resources").update({ archived_at: archived ? new Date().toISOString() : null }).eq("workspace_id", workspaceId).in("id", ids);
  if (error) return dbFail(error);
  paths(workspaceId);
  return ok(null);
}

export async function togglePin(workspaceId: string, id: string, pinned: boolean): Promise<ActionResult> {
  const { supabase } = await authed();
  const { data, error } = await supabase.from("resources").update({ is_pinned: pinned }).eq("id", id).select("id");
  if (error) return dbFail(error);
  if (!data?.length) return fail("Only the contributor or a team leader can pin this.");
  paths(workspaceId, id);
  return ok(null);
}

export async function toggleBookmark(workspaceId: string, id: string, starred: boolean): Promise<ActionResult> {
  const { supabase, user } = await authed();
  const { error } = starred
    ? await supabase.from("resource_bookmarks").upsert({ user_id: user.id, resource_id: id, workspace_id: workspaceId }, { ignoreDuplicates: true })
    : await supabase.from("resource_bookmarks").delete().eq("user_id", user.id).eq("resource_id", id);
  if (error) return dbFail(error);
  revalidatePath(`/w/${workspaceId}`, "layout");
  return ok(null);
}

export async function bulkAddTags(workspaceId: string, ids: string[], names: string[]): Promise<ActionResult> {
  const clean = names.map((n) => n.trim()).filter(Boolean).slice(0, 10);
  if (!clean.length || !ids.length) return fail("Choose resources and at least one tag.");
  const { supabase } = await authed();
  const { data: existing } = await supabase.from("tags").select("id, name").eq("workspace_id", workspaceId);
  const byName = new Map((existing ?? []).map((t) => [t.name.toLowerCase(), t.id]));
  const missing = clean.filter((n) => !byName.has(n.toLowerCase()));
  if (missing.length) {
    const { data: created, error } = await supabase.from("tags").insert(missing.map((name) => ({ workspace_id: workspaceId, name }))).select("id, name");
    if (error) return dbFail(error);
    (created ?? []).forEach((t) => byName.set(t.name.toLowerCase(), t.id));
  }
  const rows = ids.flatMap((rid) => clean.map((n) => ({ resource_id: rid, tag_id: byName.get(n.toLowerCase())!, workspace_id: workspaceId })));
  const { error } = await supabase.from("resource_tags").upsert(rows, { ignoreDuplicates: true });
  if (error) return dbFail(error);
  paths(workspaceId);
  return ok(null);
}

export async function moveToFolder(workspaceId: string, ids: string[], folderId: string | null): Promise<ActionResult> {
  const { supabase } = await authed();
  const { data, error } = await supabase.from("resources").update({ folder_id: folderId }).eq("workspace_id", workspaceId).in("id", ids).select("id");
  if (error) return dbFail(error);
  paths(workspaceId);
  if ((data?.length ?? 0) < ids.length) return fail(`Moved ${data?.length ?? 0} of ${ids.length}. You can only move resources you collected.`);
  return ok(null);
}

export async function createFolder(workspaceId: string, name: string, parentId: string | null, kind: "library" | "notes" = "library"): Promise<ActionResult<{ id: string }>> {
  const p = parse(z.string().trim().min(1, "Name the folder").max(80), name);
  if (!p.success) return p.result;
  const { supabase } = await authed();
  const { data, error } = await supabase.from("folders").insert({ workspace_id: workspaceId, name: p.data, parent_id: parentId, kind }).select("id").single();
  if (error) return dbFail(error);
  revalidatePath(`/w/${workspaceId}`, "layout");
  return ok({ id: data.id });
}

export async function renameFolder(workspaceId: string, id: string, name: string): Promise<ActionResult> {
  const p = parse(z.string().trim().min(1).max(80), name);
  if (!p.success) return p.result;
  const { supabase } = await authed();
  const { error } = await supabase.from("folders").update({ name: p.data }).eq("id", id);
  if (error) return dbFail(error);
  revalidatePath(`/w/${workspaceId}`, "layout");
  return ok(null);
}

export async function deleteFolder(workspaceId: string, id: string): Promise<ActionResult> {
  const { supabase } = await authed();
  const { error } = await supabase.from("folders").delete().eq("id", id);
  if (error) return dbFail(error);
  revalidatePath(`/w/${workspaceId}`, "layout");
  return ok(null);
}
