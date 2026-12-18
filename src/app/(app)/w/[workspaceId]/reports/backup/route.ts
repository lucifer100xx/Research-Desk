import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/server/session";
import type { Database } from "@/lib/supabase/database.types";

type Table = keyof Database["public"]["Tables"];

// Workspace tables in the backup, keyed by workspace_id. Left out on purpose:
// notifications and bookmarks (personal), invitations (contain access tokens),
// and file contents (download those from the library; the backup lists them).
const TABLES: Table[] = [
  "research_questions", "folders", "tags", "resources", "resource_tags", "resource_files", "pdf_annotations",
  "literature_columns", "literature_reviews", "research_gaps",
  "findings", "finding_sources", "finding_questions",
  "notes", "note_versions",
  "milestones", "events", "tasks", "task_assignees", "task_checklist_items", "task_resources", "task_dependencies",
  "channels", "messages", "comments", "reviews", "activity_log",
];

export async function GET(_request: NextRequest, ctx: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await ctx.params;
  if (!isUuid(workspaceId)) return new NextResponse("Not found", { status: 404 });
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return new NextResponse("Sign in to export", { status: 401 });
  const { data: me } = await supabase.from("workspace_members").select("role").eq("workspace_id", workspaceId).eq("user_id", auth.user.id).maybeSingle();
  if (!me) return new NextResponse("Not found", { status: 404 });
  if (me.role !== "owner" && me.role !== "team_leader") {
    return new NextResponse("Only the owner and team leaders can download a full workspace backup.", { status: 403 });
  }

  const [{ data: workspace }, { data: members }] = await Promise.all([
    supabase.from("workspaces").select("*").eq("id", workspaceId).single(),
    supabase.from("workspace_members").select("user_id, role, joined_at, profile:profiles!workspace_members_user_id_fkey(full_name, email)").eq("workspace_id", workspaceId),
  ]);

  const data: Record<string, unknown[]> = {};
  for (const table of TABLES) {
    const rows: unknown[] = [];
    // PostgREST caps a response at 1000 rows, so page through.
    for (let from = 0; ; from += 1000) {
      const { data: page, error } = await supabase.from(table).select("*").eq("workspace_id" as never, workspaceId as never).range(from, from + 999);
      if (error) return new NextResponse(`Backup failed while reading ${table}`, { status: 500 });
      rows.push(...(page ?? []).map((r) => {
        // Search vectors are derived data and only add bulk.
        // Drop derived columns: the search index, and the live-editing state (the JSON content holds the text).
        const { search: _search, ydoc: _ydoc, ...rest } = r as Record<string, unknown>;
        void _search;
        void _ydoc;
        return rest;
      }));
      if (!page || page.length < 1000) break;
    }
    data[table] = rows;
  }

  const now = new Date().toISOString();
  const body = {
    format: "researchdesk-workspace-backup",
    version: 1,
    exported_at: now,
    exported_by: auth.user.id,
    notes:
      "Rows visible to the exporting member. Other members' private notes are not included. Uploaded files are listed in resource_files; download their contents from the library.",
    workspace,
    members: (members ?? []).map((m) => ({ user_id: m.user_id, role: m.role, joined_at: m.joined_at, full_name: m.profile?.full_name ?? null, email: m.profile?.email ?? null })),
    data,
  };
  const slug = (workspace?.name ?? "workspace").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 50) || "workspace";
  return new NextResponse(JSON.stringify(body, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${encodeURIComponent(slug)}-backup-${now.slice(0, 10)}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
