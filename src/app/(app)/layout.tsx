import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getDict, listMyWorkspaces, requireProfile } from "@/server/session";
import { TopNav } from "@/components/shell/top-nav";
import { CommandPalette } from "@/components/shell/command-palette";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireProfile();
  const [t, workspaces] = await Promise.all([getDict(), listMyWorkspaces()]);
  if (!profile.onboarded_at && workspaces.length === 0) redirect("/onboarding");

  const supabase = await createClient();
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .is("read_at", null);

  const fallback = workspaces.find((w) => w.id === profile.last_workspace_id)?.id ?? workspaces[0]?.id ?? null;
  return (
    <div className="min-h-dvh bg-bg">
      <TopNav
        t={t}
        profile={{ id: profile.id, full_name: profile.full_name, email: profile.email }}
        fallbackWorkspaceId={fallback}
        unread={count ?? 0}
        isSupervisor={workspaces.some((w) => w.role === "supervisor")}
        isReviewer={workspaces.some((w) => w.role === "supervisor" || w.role === "owner" || w.role === "team_leader")}
      />
      <CommandPalette fallbackWorkspaceId={fallback} />
      {children}
    </div>
  );
}
