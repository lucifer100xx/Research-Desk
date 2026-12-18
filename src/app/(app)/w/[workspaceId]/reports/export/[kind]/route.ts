import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/server/session";
import { toCsv } from "@/lib/csv";
import { CONFIDENCE, FINDING_STATUS, TASK_PRIORITY, TASK_STATUS_LABEL, type FindingStatus } from "@/lib/constants";

const name = (p: { full_name: string | null; email: string | null } | null | undefined) => (p ? p.full_name || p.email?.split("@")[0] || "" : "");

// Findings and tasks as CSV. RLS limits rows to workspaces the caller belongs to.
export async function GET(_request: NextRequest, ctx: { params: Promise<{ workspaceId: string; kind: string }> }) {
  const { workspaceId, kind } = await ctx.params;
  if (!isUuid(workspaceId) || !["findings.csv", "tasks.csv"].includes(kind)) return new NextResponse("Not found", { status: 404 });
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return new NextResponse("Sign in to export", { status: 401 });

  const { data: people } = await supabase.from("workspace_members").select("user_id, profile:profiles!workspace_members_user_id_fkey(full_name, email)").eq("workspace_id", workspaceId);
  if (!people?.some((p) => p.user_id === auth.user!.id)) return new NextResponse("Not found", { status: 404 });
  const who = new Map(people.map((p) => [p.user_id, name(p.profile)]));
  const stamp = new Date().toISOString().slice(0, 10);
  let csv: string;

  if (kind === "findings.csv") {
    const { data: rows, error } = await supabase
      .from("findings")
      .select("id, title, body, category, confidence, status, contributor_id, reviewer_id, verified_at, created_at")
      .eq("workspace_id", workspaceId)
      .order("created_at");
    if (error) return new NextResponse("Export failed", { status: 500 });
    const ids = (rows ?? []).map((r) => r.id);
    const { data: srcs } = ids.length ? await supabase.from("finding_sources").select("finding_id, kind, page_ref, resource:resources(title)").in("finding_id", ids) : { data: [] };
    const evidence = (fid: string, k: string) =>
      (srcs ?? []).filter((s) => s.finding_id === fid && s.kind === k).map((s) => `${s.resource?.title ?? "Note"}${s.page_ref ? ` (p. ${s.page_ref})` : ""}`).join("; ");
    csv = toCsv(
      ["Title", "Statement", "Category", "Confidence", "Status", "Supporting sources", "Contradicting sources", "Contributor", "Reviewer", "Verified on", "Created"],
      (rows ?? []).map((f) => [
        f.title, f.body, f.category, CONFIDENCE[f.confidence].label, FINDING_STATUS[f.status as FindingStatus].label,
        evidence(f.id, "supporting"), evidence(f.id, "contradicting"),
        f.contributor_id ? who.get(f.contributor_id) ?? "Former member" : "", f.reviewer_id ? who.get(f.reviewer_id) ?? "Former member" : "",
        f.verified_at?.slice(0, 10) ?? "", f.created_at.slice(0, 10),
      ]),
    );
  } else {
    const { data: rows, error } = await supabase
      .from("tasks")
      .select("id, title, description, status, priority, start_date, due_date, completed_at, created_by, parent_id, milestone:milestones(title), assignees:task_assignees(user_id)")
      .eq("workspace_id", workspaceId)
      .order("created_at");
    if (error) return new NextResponse("Export failed", { status: 500 });
    const titles = new Map((rows ?? []).map((t) => [t.id, t.title]));
    csv = toCsv(
      ["Title", "Description", "Status", "Priority", "Assignees", "Milestone", "Parent task", "Start", "Due", "Completed", "Created by"],
      (rows ?? []).map((t) => [
        t.title, t.description, TASK_STATUS_LABEL[t.status], TASK_PRIORITY[t.priority].label,
        t.assignees.map((a) => who.get(a.user_id) ?? "Former member").join("; "), t.milestone?.title ?? "",
        t.parent_id ? titles.get(t.parent_id) ?? "" : "", t.start_date ?? "", t.due_date ?? "", t.completed_at?.slice(0, 10) ?? "",
        t.created_by ? who.get(t.created_by) ?? "Former member" : "",
      ]),
    );
  }
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${kind.replace(".csv", "")}-${stamp}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
