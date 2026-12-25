import { redirect } from "next/navigation";
import dynamic from "next/dynamic";
import { createClient } from "@/lib/supabase/server";
import { getDict, listMyWorkspaces, requireProfile } from "@/server/session";
import { TopNav } from "@/components/shell/top-nav";

// cmdk + radix dialog only load when the palette is first needed, not on every page.
const CommandPalette = dynamic(() => import("@/components/shell/command-palette").then((m) => m.CommandPalette));

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireProfile();
  const supabase = await createClient();
  const [t, workspaces, { count }] = await Promise.all([
    getDict(),
    listMyWorkspaces(),
    supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
  ]);
  if (!profile.onboarded_at && workspaces.length === 0) redirect("/onboarding");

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
