import type { Database } from "@/lib/supabase/database.types";

export type Role = Database["public"]["Enums"]["workspace_role"];

export const ROLE_LABEL: Record<Role, string> = {
  owner: "Owner",
  team_leader: "Team Leader",
  researcher: "Researcher",
  supervisor: "Supervisor",
  viewer: "Viewer",
};

export const ROLE_DESCRIPTION: Record<Role, string> = {
  owner: "Full control, including deleting the workspace and transferring ownership.",
  team_leader: "Manages members, settings and everyone's research content.",
  researcher: "Collects resources, writes notes and findings, works on tasks.",
  supervisor: "Reads everything, reviews and verifies evidence, gives feedback.",
  viewer: "Read-only access.",
};

// These mirror the SQL helpers in app.* — the database is the source of truth,
// these only decide what the UI offers.
export const canEdit = (r?: Role | null) => r === "owner" || r === "team_leader" || r === "researcher";
export const canManage = (r?: Role | null) => r === "owner" || r === "team_leader";
export const canReview = (r?: Role | null) => r === "owner" || r === "team_leader" || r === "supervisor";
export const canParticipate = (r?: Role | null) => !!r && r !== "viewer";

export function assignableRoles(actor: Role | null | undefined): Role[] {
  if (actor === "owner") return ["team_leader", "researcher", "supervisor", "viewer"];
  if (actor === "team_leader") return ["researcher", "supervisor", "viewer"];
  return [];
}
