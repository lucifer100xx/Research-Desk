import Link from "next/link";
import { Archive } from "lucide-react";
import { getDict, getWorkspaceContext, listMyWorkspaces } from "@/server/session";
import { Sidebar, WorkspaceSwitcher } from "@/components/shell/sidebar";
import { MobileNav } from "@/components/shell/mobile-nav";
import { canEdit } from "@/lib/permissions";

export default async function WorkspaceLayout({ children, params }: { children: React.ReactNode; params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await params;
  const { supabase, user, workspace, role } = await getWorkspaceContext(workspaceId);
  const [t, workspaces, { data: starred }, { data: folders }] = await Promise.all([
    getDict(),
    listMyWorkspaces(),
    supabase
      .from("resource_bookmarks")
      .select("resource:resources(id, title, deleted_at)")
      .eq("workspace_id", workspaceId)
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(8),
    supabase.from("folders").select("id, name, parent_id").eq("workspace_id", workspaceId).eq("kind", "library").order("name"),
  ]);
  // Remember the last workspace for /dashboard. Fire and forget.
  void supabase.from("profiles").update({ last_workspace_id: workspaceId }).eq("id", user.id).neq("last_workspace_id", workspaceId);

  const ws = { id: workspace.id, name: workspace.name, type: workspace.type, icon: workspace.icon, color: workspace.color, archived_at: workspace.archived_at };
  return (
    <div className="flex">
      <Sidebar
        workspace={ws}
        workspaces={workspaces}
        role={role}
        t={t}
        starred={(starred ?? []).flatMap((s) => (s.resource && !s.resource.deleted_at ? [{ id: s.resource.id, title: s.resource.title }] : []))}
        folders={folders ?? []}
      />
      <div className="min-w-0 flex-1">
        <div className="no-print border-b border-line bg-sidebar px-3 py-2 lg:hidden">
          <WorkspaceSwitcher current={ws} workspaces={workspaces} role={role} t={t} />
        </div>
        <main id="main" className="mx-auto w-full max-w-[1280px] px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-12">
          {workspace.archived_at ? (
            <div role="status" className="no-print mb-5 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-line bg-card-muted px-4 py-2.5 text-[13px] text-ink">
              <Archive className="h-4 w-4 text-muted" aria-hidden="true" />
              <span>This workspace is archived and read-only.</span>
              {role === "owner" ? <Link href={`/w/${workspaceId}/settings`} className="font-medium text-primary hover:underline">Restore it in settings</Link> : null}
            </div>
          ) : null}
          {children}
        </main>
      </div>
      <MobileNav t={t} canAdd={canEdit(role) && !workspace.archived_at} />
    </div>
  );
}
