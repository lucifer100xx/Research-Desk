import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/server/session";
import { loadReport, parseReportOptions } from "@/server/report";
import { reportTitle } from "@/server/report-markdown";
import { reportToDocx } from "@/server/report-docx";

export async function GET(request: NextRequest, ctx: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await ctx.params;
  if (!isUuid(workspaceId)) return new NextResponse("Not found", { status: 404 });
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return new NextResponse("Sign in to export", { status: 401 });
  const { data: member } = await supabase.from("workspace_members").select("role").eq("workspace_id", workspaceId).eq("user_id", auth.user.id).maybeSingle();
  if (!member) return new NextResponse("Not found", { status: 404 });
  const { data: me } = await supabase.from("profiles").select("full_name, email").eq("id", auth.user.id).single();

  const options = parseReportOptions(Object.fromEntries(request.nextUrl.searchParams));
  const data = await loadReport(workspaceId, options);
  const today = new Date().toISOString().slice(0, 10);
  const file = await reportToDocx(data, { author: me?.full_name || me?.email || "a workspace member", generatedOn: today });
  const slug = reportTitle(data).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 60) || "report";
  return new NextResponse(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${encodeURIComponent(slug)}-${today}.docx"; filename*=UTF-8''${encodeURIComponent(slug)}-${today}.docx`,
      "Cache-Control": "private, no-store",
    },
  });
}
