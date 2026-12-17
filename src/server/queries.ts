import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Role } from "@/lib/permissions";

export type Member = { user_id: string; role: Role; joined_at: string; full_name: string; email: string | null; institution: string | null };

export const getMembers = cache(async (workspaceId: string): Promise<Member[]> => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("workspace_members")
    .select("user_id, role, joined_at, profile:profiles!workspace_members_user_id_fkey(full_name, email, institution)")
    .eq("workspace_id", workspaceId)
    .order("joined_at");
  return (data ?? []).map((m) => ({
    user_id: m.user_id,
    role: m.role as Role,
    joined_at: m.joined_at,
    full_name: m.profile?.full_name ?? "",
    email: m.profile?.email ?? null,
    institution: m.profile?.institution ?? null,
  }));
});

/** Everyone who can appear as an actor in this workspace, keyed by id. */
export async function getPeopleMap(workspaceId: string) {
  const members = await getMembers(workspaceId);
  return new Map(members.map((m) => [m.user_id, { full_name: m.full_name, email: m.email }]));
}

export const getResearchQuestions = cache(async (workspaceId: string) => {
  const supabase = await createClient();
  const { data } = await supabase.from("research_questions").select("id, question, position").eq("workspace_id", workspaceId).order("position");
  return data ?? [];
});

export const getFolders = cache(async (workspaceId: string, kind: "library" | "notes" = "library") => {
  const supabase = await createClient();
  const { data } = await supabase.from("folders").select("id, name, parent_id").eq("workspace_id", workspaceId).eq("kind", kind).order("name");
  return data ?? [];
});

export const getTags = cache(async (workspaceId: string) => {
  const supabase = await createClient();
  const { data } = await supabase.from("tags").select("id, name, color").eq("workspace_id", workspaceId).order("name");
  return data ?? [];
});

export async function getProgress(workspaceId: string) {
  const supabase = await createClient();
  const { data } = await supabase.rpc("workspace_progress", { p_workspace: workspaceId });
  const row = data?.[0];
  return { progress: row?.progress ?? null, method: (row?.method ?? "none") as "milestones" | "tasks" | "none" };
}
