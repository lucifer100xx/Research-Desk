import { expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

export const PASSWORD = "correct-horse-42";
const MAILPIT = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

export const admin = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

export const uniqueEmail = (label: string) => `e2e-${label}-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}@example.test`;

/** A confirmed, onboarded user created through the admin API. */
export async function createUser(label: string, fullName: string) {
  const email = uniqueEmail(label);
  const { data, error } = await admin().auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: fullName } });
  if (error) throw error;
  await admin().from("profiles").update({ full_name: fullName, onboarded_at: new Date().toISOString() }).eq("id", data.user.id);
  return { id: data.user.id, email };
}

export async function addMember(workspaceId: string, userId: string, role: "team_leader" | "researcher" | "supervisor" | "viewer", invitedBy: string) {
  const { error } = await admin().from("workspace_members").insert({ workspace_id: workspaceId, user_id: userId, role, invited_by: invitedBy });
  if (error) throw error;
}

export async function signIn(page: Page, email: string) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: /^Sign in$/ }).click();
  await page.waitForURL(/\/(w|workspaces|dashboard)/);
}

/** Waits for the confirmation email in Mailpit and returns its 6-digit code. */
export async function confirmationCode(email: string) {
  for (let i = 0; i < 40; i++) {
    const list = (await (await fetch(`${MAILPIT}/api/v1/messages?limit=50`)).json()) as { messages?: { ID: string; To: { Address: string }[] }[] };
    const hit = list.messages?.find((m) => m.To.some((t) => t.Address === email));
    if (hit) {
      const msg = (await (await fetch(`${MAILPIT}/api/v1/message/${hit.ID}`)).json()) as { HTML: string; Text: string };
      const m = /\b(\d{6})\b/.exec(msg.Text || msg.HTML.replace(/<[^>]+>/g, " "));
      if (m) return m[1];
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No confirmation email for ${email}`);
}

/** Fails the test on uncaught page errors. */
export function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return { assertNone: () => expect(errors, errors.join("\n")).toEqual([]) };
}
