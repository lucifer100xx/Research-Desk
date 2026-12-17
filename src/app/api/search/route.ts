import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/server/session";

const TYPES = new Set(["resource", "note", "task", "finding", "discussion", "dataset", "citation", "member"]);

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const workspace = sp.get("w");
  const q = (sp.get("q") ?? "").slice(0, 200);
  const type = sp.get("type");
  const contributor = sp.get("by");
  if (!isUuid(workspace) || q.trim().length < 2) return NextResponse.json({ results: [] });

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  // search_workspace runs with the caller's permissions, so RLS filters every row.
  const { data, error } = await supabase.rpc("search_workspace", {
    p_workspace: workspace,
    p_query: q,
    p_types: type && TYPES.has(type) ? [type] : undefined,
    p_contributor: isUuid(contributor) ? contributor : undefined,
    p_limit: 30,
  });
  if (error) {
    console.error("[search]", error.code, error.message);
    return NextResponse.json({ results: [], error: "Search failed" }, { status: 500 });
  }
  return NextResponse.json({ results: data ?? [] }, { headers: { "Cache-Control": "private, no-store" } });
}
