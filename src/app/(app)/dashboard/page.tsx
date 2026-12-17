import { redirect } from "next/navigation";
import { listMyWorkspaces, requireProfile } from "@/server/session";

export default async function DashboardRedirect() {
  const profile = await requireProfile();
  const workspaces = await listMyWorkspaces();
  const active = workspaces.filter((w) => !w.archived_at);
  const target = active.find((w) => w.id === profile.last_workspace_id) ?? active[0] ?? workspaces[0];
  if (target) redirect(`/w/${target.id}`);
  redirect(profile.onboarded_at ? "/workspaces" : "/onboarding");
}
