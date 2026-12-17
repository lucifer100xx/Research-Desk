import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { getDictionary, type Locale } from "@/lib/i18n";
import type { Role } from "@/lib/permissions";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: string | null | undefined): v is string => !!v && UUID_RE.test(v);

export const getUser = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user ?? null;
});

export const getProfile = cache(async () => {
  const user = await getUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  return data;
});

export async function requireUser() {
  const user = await getUser();
  if (!user) redirect("/sign-in");
  return user;
}

export async function requireProfile() {
  const profile = await getProfile();
  if (!profile) redirect("/sign-in");
  return profile;
}

export const listMyWorkspaces = cache(async () => {
  const user = await getUser();
  if (!user) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("workspace_members")
    .select("role, workspace:workspaces(id, name, type, icon, color, archived_at, deadline, updated_at)")
    .eq("user_id", user.id);
  return (data ?? [])
    .filter((m) => m.workspace)
    .map((m) => ({ ...m.workspace!, role: m.role as Role }))
    .sort((a, b) => a.name.localeCompare(b.name));
});

export const getWorkspaceContext = cache(async (workspaceId: string) => {
  if (!isUuid(workspaceId)) notFound();
  const user = await requireUser();
  const supabase = await createClient();
  const [{ data: workspace }, { data: member }] = await Promise.all([
    supabase.from("workspaces").select("*").eq("id", workspaceId).maybeSingle(),
    supabase.from("workspace_members").select("role").eq("workspace_id", workspaceId).eq("user_id", user.id).maybeSingle(),
  ]);
  if (!workspace || !member) notFound();
  return { supabase, user, workspace, role: member.role as Role };
});

export async function getLocale(): Promise<Locale> {
  const profile = await getProfile();
  if (profile?.locale === "bn" || profile?.locale === "en") return profile.locale;
  const store = await cookies();
  return store.get("rd-locale")?.value === "bn" ? "bn" : "en";
}

export async function getDict() {
  return getDictionary(await getLocale());
}
