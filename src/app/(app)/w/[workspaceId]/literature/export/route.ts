import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/server/session";
import { formatAuthors, type Author } from "@/lib/normalize";
import { LIT_FIELDS, customValue } from "@/lib/literature";
import { toCsv } from "@/lib/csv";

// The literature matrix as CSV. RLS limits rows to workspaces the caller belongs to.
export async function GET(_request: NextRequest, ctx: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await ctx.params;
  if (!isUuid(workspaceId)) return new NextResponse("Not found", { status: 404 });
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return new NextResponse("Sign in to export", { status: 401 });

  const [{ data: entries, error }, { data: columns }] = await Promise.all([
    supabase
      .from("literature_reviews")
      .select("*, resource:resources(title, authors, year, journal, doi, deleted_at), approver:profiles!literature_reviews_approved_by_fkey(full_name, email)")
      .eq("workspace_id", workspaceId)
      .order("created_at"),
    supabase.from("literature_columns").select("id, label").eq("workspace_id", workspaceId).order("position"),
  ]);
  if (error) return new NextResponse("Export failed", { status: 500 });
  const cols = columns ?? [];
  const rows = (entries ?? []).filter((e) => e.resource && !e.resource.deleted_at);
  const csv = toCsv(
    ["Title", "Authors", "Year", "Journal", "DOI", "Screening", "Exclusion reason", "Relevance", ...LIT_FIELDS.map((f) => f.label), ...cols.map((c) => c.label), "Approved by", "Approved on"],
    rows.map((e) => [
      e.resource!.title,
      formatAuthors(Array.isArray(e.resource!.authors) ? (e.resource!.authors as Author[]) : [], 50),
      e.resource!.year ?? "",
      e.resource!.journal ?? "",
      e.resource!.doi ?? "",
      e.screening_status,
      e.exclusion_reason ?? "",
      e.relevance ?? "",
      ...LIT_FIELDS.map((f) => e[f.key] ?? ""),
      ...cols.map((c) => customValue(e.custom, c.id)),
      e.approved_at ? e.approver?.full_name || e.approver?.email || "Former member" : "",
      e.approved_at ? e.approved_at.slice(0, 10) : "",
    ]),
  );
  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="literature-review-${stamp}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
