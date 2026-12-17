import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/server/session";
import { loadCitable, parseScope } from "@/server/citation-scope";
import { CITATION_STYLES, formatBibliography, toBibtex, toRis, type CitationStyle } from "@/lib/citations";

export async function GET(request: NextRequest, ctx: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await ctx.params;
  if (!isUuid(workspaceId)) return new NextResponse("Not found", { status: 404 });
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return new NextResponse("Sign in to export", { status: 401 });
  const sp = request.nextUrl.searchParams;
  const format = sp.get("format") ?? "txt";
  const style: CitationStyle = CITATION_STYLES.some((s) => s.value === sp.get("style")) ? (sp.get("style") as CitationStyle) : "apa";
  let rows;
  try {
    rows = await loadCitable(workspaceId, parseScope(sp.get("scope")), sp.get("folder"));
  } catch {
    return new NextResponse("Export failed", { status: 500 });
  }
  const stamp = new Date().toISOString().slice(0, 10);
  const send = (body: string, type: string, ext: string) =>
    new NextResponse(body, {
      headers: {
        "Content-Type": `${type}; charset=utf-8`,
        "Content-Disposition": `attachment; filename="bibliography-${stamp}.${ext}"`,
        "Cache-Control": "private, no-store",
      },
    });
  if (format === "bibtex") return send(toBibtex(rows), "application/x-bibtex", "bib");
  if (format === "ris") return send(toRis(rows), "application/x-research-info-systems", "ris");
  return send(formatBibliography(rows, style).join("\n\n") + "\n", "text/plain", `${style}.txt`);
}
