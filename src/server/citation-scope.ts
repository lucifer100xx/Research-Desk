import "server-only";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/server/session";
import { sortForBibliography } from "@/lib/citations";

export const CITATION_SCOPES = [
  { value: "all", label: "Whole library" },
  { value: "verified", label: "Verified sources only" },
  { value: "review", label: "Included in the literature review" },
  { value: "findings", label: "Cited by findings" },
] as const;
export type CitationScope = (typeof CITATION_SCOPES)[number]["value"];

export function parseScope(v: string | null | undefined): CitationScope {
  return CITATION_SCOPES.some((s) => s.value === v) ? (v as CitationScope) : "all";
}

/** Resources for a bibliography. RLS keeps this to workspaces the caller belongs to. */
export async function loadCitable(workspaceId: string, scope: CitationScope, folder?: string | null) {
  const supabase = await createClient();
  let q = supabase
    .from("resources")
    .select("id, type, title, authors, year, journal, publisher, volume, issue, pages, doi, url, review_status, contributor_id")
    .eq("workspace_id", workspaceId)
    .is("deleted_at", null)
    .is("archived_at", null)
    .limit(2000);
  if (scope === "verified") q = q.eq("review_status", "verified");
  if (isUuid(folder)) q = q.eq("folder_id", folder);
  if (scope === "review" || scope === "findings") {
    const { data } =
      scope === "review"
        ? await supabase.from("literature_reviews").select("resource_id").eq("workspace_id", workspaceId).eq("screening_status", "included")
        : await supabase.from("finding_sources").select("resource_id").eq("workspace_id", workspaceId).not("resource_id", "is", null);
    const ids = [...new Set((data ?? []).map((d) => d.resource_id).filter((x): x is string => !!x))];
    q = q.in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
  }
  const { data, error } = await q;
  if (error) throw error;
  return sortForBibliography(data ?? []);
}
