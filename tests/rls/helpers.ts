import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

export type Db = SupabaseClient<Database>;
export type Role = Database["public"]["Enums"]["workspace_role"];

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

/** RLS tests only run against a local stack, never a hosted project. */
export const rlsEnabled = !!(anonKey && serviceKey && /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url));

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
export const admin = () => createClient<Database>(url, serviceKey, opts);

const PASSWORD = "rls-test-password-1";
const run = Date.now().toString(36);
let n = 0;

export type TestUser = { id: string; email: string; db: Db };

/** Creates a confirmed user and returns a client signed in as them. */
export async function makeUser(label: string): Promise<TestUser> {
  const email = `rls-${run}-${label}-${n++}@example.test`;
  const { data, error } = await admin().auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: `RLS ${label}` } });
  if (error) throw error;
  const db = createClient<Database>(url, anonKey, opts);
  const { error: signInError } = await db.auth.signInWithPassword({ email, password: PASSWORD });
  if (signInError) throw signInError;
  return { id: data.user.id, email, db };
}

/** A workspace created through the owner's own client, so every trigger runs as in the app. */
export async function makeWorkspace(owner: TestUser, members: [TestUser, Role][] = [], extra: Partial<Database["public"]["Tables"]["workspaces"]["Insert"]> = {}) {
  const { data, error } = await owner.db
    .from("workspaces")
    .insert({ name: `RLS workspace ${run}`, owner_id: owner.id, created_by: owner.id, ...extra })
    .select("id")
    .single();
  if (error) throw error;
  if (members.length) {
    // Membership normally comes from accepting an invitation; the service role stands in for that step.
    const { error: e } = await admin().from("workspace_members").insert(members.map(([u, role]) => ({ workspace_id: data.id, user_id: u.id, role, invited_by: owner.id })));
    if (e) throw e;
  }
  return data.id;
}

export async function cleanup(users: TestUser[], workspaceIds: string[]) {
  const a = admin();
  for (const id of workspaceIds) await a.from("workspaces").delete().eq("id", id);
  for (const u of users) await a.auth.admin.deleteUser(u.id);
}
