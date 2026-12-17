import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/server/session";
import { toBibtex, toRis } from "@/lib/citations";
import { formatAuthors } from "@/lib/normalize";
import { toCsv } from "@/lib/csv";

// Exports selected (or all) library resources. RLS limits rows to the caller's workspaces.
export async function GET(request: NextRequest, ctx: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await ctx.params;
  if (!isUuid(workspaceId)) return new NextResponse("Not found", { status: 404 });
  const sp = request.nextUrl.searchParams;
  const format = sp.get("format") ?? "csv";
  const ids = (sp.get("ids") ?? "").split(",").filter(isUuid).slice(0, 1000);

  const supabase = await createClient();
  let q = supabase
    .from("resources")
    .select("id, type, title, authors, year, journal, publisher, volume, issue, pages, doi, url, abstract, summary, key_findings, relevance, collection_reason, methodology, limitations, page_references, review_status, created_at, contributor:profiles!resources_contributor_id_fkey(full_name, email)")
    .eq("workspace_id", workspaceId)
    .is("deleted_at", null)
    .order("created_at");
  if (ids.length) q = q.in("id", ids);
  const { data, error } = await q;
  if (error) return new NextResponse("Export failed", { status: 500 });
  const rows = data ?? [];
  const stamp = new Date().toISOString().slice(0, 10);
  const headers = (type: string, ext: string) => ({
    "Content-Type": `${type}; charset=utf-8`,
    "Content-Disposition": `attachment; filename="researchdesk-library-${stamp}.${ext}"`,
    "Cache-Control": "private, no-store",
  });

  if (format === "bibtex") return new NextResponse(toBibtex(rows), { headers: headers("application/x-bibtex", "bib") });
  if (format === "ris") return new NextResponse(toRis(rows), { headers: headers("application/x-research-info-systems", "ris") });
  if (format === "json") return new NextResponse(JSON.stringify(rows, null, 2), { headers: headers("application/json", "json") });

  const csv = toCsv(
    ["Title", "Type", "Authors", "Year", "Journal", "Publisher", "DOI", "URL", "Status", "Collected by", "Collected on", "Why it matters", "Key findings", "Methodology", "Limitations", "Page references"],
    rows.map((r) => [
      r.title, r.type, formatAuthors(r.authors, 50), r.year ?? "", r.journal ?? "", r.publisher ?? "", r.doi ?? "", r.url ?? "", r.review_status,
      r.contributor?.full_name || r.contributor?.email || "Former member", r.created_at.slice(0, 10), r.relevance ?? "", r.key_findings.join(" | "),
      r.methodology ?? "", r.limitations ?? "", r.page_references ?? "",
    ]),
  );
  return new NextResponse(csv, { headers: headers("text/csv", "csv") });
}
