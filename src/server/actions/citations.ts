"use server";

import { z } from "zod";
import { authed, fail, ok, optionalText, parse, uuid, type ActionResult } from "@/server/action";
import { parseReferences } from "@/lib/citations";
import { normalizeDoi } from "@/lib/normalize";
import { checkDuplicates, createResource, type Duplicate } from "./resources";

export type ParsedReference = ReturnType<typeof parseReferences>[number] & { key: string; duplicates: Duplicate[] };

const MAX_TEXT = 1_000_000;
const MAX_ITEMS = 300;

function detect(text: string): "ris" | "bibtex" | null {
  if (/^\s*TY\s{2}-/m.test(text)) return "ris";
  if (/@\w+\s*[{(]/.test(text)) return "bibtex";
  return null;
}

/** Parses pasted or uploaded BibTeX/RIS and flags entries already in the workspace. Nothing is saved. */
export async function previewReferences(workspaceId: string, text: string): Promise<ActionResult<{ format: "ris" | "bibtex"; items: ParsedReference[] }>> {
  if (!uuid.safeParse(workspaceId).success) return fail("Unknown workspace");
  if (!text.trim()) return fail("Paste BibTeX or RIS, or choose a .bib or .ris file.");
  if (text.length > MAX_TEXT) return fail("That file is too large. Import it in parts of under 1 MB.");
  const format = detect(text);
  if (!format) return fail("This doesn't look like BibTeX or RIS. BibTeX entries start with @article{…}, RIS records with TY  -.");
  await authed();
  let parsed: ReturnType<typeof parseReferences>;
  try {
    parsed = parseReferences(text);
  } catch {
    return fail(`The ${format === "ris" ? "RIS" : "BibTeX"} couldn't be read. Check it for unbalanced braces or missing fields.`);
  }
  if (!parsed.length) return fail("No entries with a title were found.");
  if (parsed.length > MAX_ITEMS) return fail(`That's ${parsed.length} entries. Import up to ${MAX_ITEMS} at a time.`);
  const items: ParsedReference[] = [];
  for (const [i, p] of parsed.entries()) {
    const duplicates = await checkDuplicates({ workspace_id: workspaceId, doi: p.doi, url: p.url, title: p.title });
    items.push({ ...p, doi: normalizeDoi(p.doi) ?? p.doi, key: `${i}`, duplicates });
  }
  return ok({ format, items });
}

const author = z.object({ given: z.string().max(120).optional(), family: z.string().max(120).optional(), literal: z.string().max(240).optional() });
const importSchema = z.object({
  workspace_id: uuid,
  format: z.enum(["ris", "bibtex"]),
  relevance: z.string().trim().min(10, "Say in a sentence why these sources matter to your research").max(4000),
  folder_id: uuid.nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
  items: z
    .array(
      z.object({
        type: z.string(),
        title: z.string().min(1).max(500),
        authors: z.array(author).max(100),
        year: z.number().int().nullable(),
        journal: optionalText(300),
        publisher: optionalText(300),
        volume: optionalText(40),
        issue: optionalText(40),
        pages: optionalText(40),
        doi: optionalText(300),
        url: optionalText(2000),
        abstract: optionalText(20000),
      }),
    )
    .min(1, "Pick at least one entry to import")
    .max(MAX_ITEMS),
});
export type ImportInput = z.input<typeof importSchema>;

export async function importReferences(input: ImportInput): Promise<ActionResult<{ created: number; failed: { title: string; error: string }[] }>> {
  const p = parse(importSchema, input);
  if (!p.success) return p.result;
  const d = p.data;
  const failed: { title: string; error: string }[] = [];
  let created = 0;
  for (const item of d.items) {
    const res = await createResource(
      {
        ...item,
        type: item.type as never,
        workspace_id: d.workspace_id,
        // An unsafe link is dropped rather than failing the whole entry.
        url: item.url && /^https?:\/\//i.test(item.url) ? item.url : null,
        relevance: d.relevance,
        folder_id: d.folder_id ?? null,
        tags: d.tags,
        metadata_source: d.format,
      },
      { allowDuplicate: true },
    );
    if (res.ok) created++;
    else failed.push({ title: item.title, error: res.error });
  }
  return ok({ created, failed });
}
