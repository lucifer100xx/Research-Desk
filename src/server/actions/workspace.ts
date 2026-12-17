"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { authed, dbFail, fail, ok, optionalDate, optionalText, parse, requiredText, uuid, type ActionResult } from "@/server/action";
import { WORKSPACE_COLORS, WORKSPACE_ICONS } from "@/lib/constants";
import { siteUrl } from "@/lib/utils";
import { sendEmail, escapeHtml } from "@/server/email";
import { createServiceClient } from "@/lib/supabase/server";

const workspaceTypes = ["thesis", "academic", "group_assignment", "market", "case_study", "personal", "custom"] as const;
const roles = ["team_leader", "researcher", "supervisor", "viewer"] as const;

const tagList = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .transform((v) =>
    (Array.isArray(v) ? v : (v ?? "").split(","))
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 20),
  );

const workspaceFields = {
  name: requiredText("Name", 1, 120),
  description: optionalText(2000),
  type: z.enum(workspaceTypes),
  objectives: optionalText(4000),
  institution: optionalText(200),
  supervisor_name: optionalText(200),
  category: optionalText(120),
  start_date: optionalDate,
  deadline: optionalDate,
  icon: z.enum(WORKSPACE_ICONS),
  color: z.enum(WORKSPACE_COLORS),
  tags: tagList,
};
const workspaceSchema = z.object({
  ...workspaceFields,
  type: workspaceFields.type.default("academic"),
  icon: workspaceFields.icon.default("book-open"),
  color: workspaceFields.color.default("sage"),
});
const workspaceUpdateSchema = z.object(workspaceFields).partial().extend({ allow_self_review: z.boolean().optional() });

export async function createWorkspace(input: z.input<typeof workspaceSchema>): Promise<ActionResult<{ id: string }>> {
  const p = parse(workspaceSchema, input);
  if (!p.success) return p.result;
  const { supabase, user } = await authed();
  const { data, error } = await supabase
    .from("workspaces")
    .insert({ ...p.data, owner_id: user.id, created_by: user.id, allow_self_review: p.data.type === "personal" })
    .select("id")
    .single();
  if (error) return dbFail(error);
  await supabase.from("profiles").update({ last_workspace_id: data.id }).eq("id", user.id);
  revalidatePath("/", "layout");
  return ok({ id: data.id });
}

export async function updateWorkspace(id: string, input: z.input<typeof workspaceUpdateSchema>): Promise<ActionResult> {
  const p = parse(workspaceUpdateSchema, input);
  if (!p.success) return p.result;
  if (p.data.start_date && p.data.deadline && p.data.deadline < p.data.start_date) {
    return fail("The deadline can't be before the start date.", { deadline: ["Pick a date on or after the start date"] });
  }
  const { supabase } = await authed();
  const { error } = await supabase.from("workspaces").update(p.data).eq("id", id);
  if (error) return dbFail(error);
  revalidatePath(`/w/${id}`, "layout");
  return ok(null);
}

export async function setWorkspaceArchived(id: string, archived: boolean): Promise<ActionResult> {
  const { supabase } = await authed();
  const { error } = await supabase.from("workspaces").update({ archived_at: archived ? new Date().toISOString() : null }).eq("id", id);
  if (error) return dbFail(error);
  revalidatePath("/", "layout");
  return ok(null);
}

export async function deleteWorkspace(id: string, confirmName: string): Promise<ActionResult> {
  const { supabase, user } = await authed();
  const { data: ws } = await supabase.from("workspaces").select("name, owner_id").eq("id", id).single();
  if (!ws || ws.owner_id !== user.id) return fail("Only the owner can delete this workspace.");
  if (confirmName.trim() !== ws.name) return fail("Type the workspace name exactly to confirm.");

  // Remove stored files first; rows cascade with the workspace.
  const { data: files } = await supabase.from("resource_files").select("storage_path").eq("workspace_id", id);
  const paths = (files ?? []).map((f) => f.storage_path);
  for (let i = 0; i < paths.length; i += 100) {
    await supabase.storage.from("resource-files").remove(paths.slice(i, i + 100));
  }
  const { error } = await supabase.from("workspaces").delete().eq("id", id);
  if (error) return dbFail(error);
  revalidatePath("/", "layout");
  redirect("/workspaces");
}

export async function switchWorkspace(id: string) {
  const { supabase, user } = await authed();
  await supabase.from("profiles").update({ last_workspace_id: id }).eq("id", user.id);
  redirect(`/w/${id}`);
}

// ---------------------------------------------------------------------------
// Profile and onboarding
// ---------------------------------------------------------------------------
const profileSchema = z.object({
  full_name: requiredText("Name", 2, 120),
  institution: optionalText(200),
  department: optionalText(200),
  research_interests: tagList,
  bio: optionalText(1000),
});

export async function updateProfile(input: z.input<typeof profileSchema>): Promise<ActionResult> {
  const p = parse(profileSchema, input);
  if (!p.success) return p.result;
  const { supabase, user } = await authed();
  const { error } = await supabase.from("profiles").update(p.data).eq("id", user.id);
  if (error) return dbFail(error);
  revalidatePath("/", "layout");
  return ok(null);
}

export async function updatePreferences(input: { theme?: "light" | "dark" | "system"; locale?: "en" | "bn"; notification_prefs?: Record<string, boolean>; ai_consent?: boolean }): Promise<ActionResult> {
  const p = parse(
    z.object({
      theme: z.enum(["light", "dark", "system"]).optional(),
      locale: z.enum(["en", "bn"]).optional(),
      notification_prefs: z.record(z.string(), z.boolean()).optional(),
      ai_consent: z.boolean().optional(),
    }),
    input,
  );
  if (!p.success) return p.result;
  const { supabase, user } = await authed();
  const { error } = await supabase.from("profiles").update(p.data).eq("id", user.id);
  if (error) return dbFail(error);
  revalidatePath("/", "layout");
  return ok(null);
}

export async function completeOnboarding(): Promise<ActionResult> {
  const { supabase, user } = await authed();
  await supabase.from("profiles").update({ onboarded_at: new Date().toISOString() }).eq("id", user.id);
  return ok(null);
}

export async function addResearchQuestions(workspaceId: string, questions: string[]): Promise<ActionResult> {
  const p = parse(z.object({ workspaceId: uuid, questions: z.array(z.string().trim().min(3).max(500)).max(20) }), {
    workspaceId,
    questions: questions.map((q) => q.trim()).filter(Boolean),
  });
  if (!p.success) return p.result;
  if (p.data.questions.length === 0) return ok(null);
  const { supabase } = await authed();
  const { count } = await supabase.from("research_questions").select("id", { count: "exact", head: true }).eq("workspace_id", workspaceId);
  const { error } = await supabase.from("research_questions").insert(
    p.data.questions.map((question, i) => ({ workspace_id: workspaceId, question, position: (count ?? 0) + i })),
  );
  if (error) return dbFail(error);
  revalidatePath(`/w/${workspaceId}`, "layout");
  return ok(null);
}

export async function updateResearchQuestion(id: string, workspaceId: string, question: string): Promise<ActionResult> {
  const p = parse(z.string().trim().min(3, "Questions need at least 3 characters").max(500), question);
  if (!p.success) return p.result;
  const { supabase } = await authed();
  const { data, error } = await supabase.from("research_questions").update({ question: p.data }).eq("id", id).eq("workspace_id", workspaceId).select("id");
  if (error) return dbFail(error);
  if (!data?.length) return fail("You don't have permission to edit research questions here.");
  revalidatePath(`/w/${workspaceId}`, "layout");
  return ok(null);
}

export async function deleteResearchQuestion(id: string, workspaceId: string): Promise<ActionResult> {
  const { supabase } = await authed();
  const { data, error } = await supabase.from("research_questions").delete().eq("id", id).eq("workspace_id", workspaceId).select("id");
  if (error) return dbFail(error);
  if (!data?.length) return fail("Only team leaders, the owner, or the person who added a question can remove it.");
  revalidatePath(`/w/${workspaceId}`, "layout");
  return ok(null);
}

// ---------------------------------------------------------------------------
// Invitations and membership
// ---------------------------------------------------------------------------
export type InviteResult = { email: string | null; link: string; emailed: boolean };

export async function createInvitations(
  workspaceId: string,
  invites: { email?: string | null; role: (typeof roles)[number] }[],
  days = 7,
): Promise<ActionResult<InviteResult[]>> {
  const p = parse(
    z.object({
      workspaceId: uuid,
      days: z.number().int().min(1).max(30),
      invites: z
        .array(z.object({ email: z.email("Enter a valid email").optional().nullable().or(z.literal("")), role: z.enum(roles) }))
        .min(1)
        .max(25),
    }),
    { workspaceId, invites, days },
  );
  if (!p.success) return p.result;
  const { supabase, user } = await authed();
  const [{ data: ws }, { data: me }] = await Promise.all([
    supabase.from("workspaces").select("name").eq("id", workspaceId).single(),
    supabase.from("profiles").select("full_name").eq("id", user.id).single(),
  ]);
  const results: InviteResult[] = [];
  for (const inv of p.data.invites) {
    const email = inv.email ? inv.email.toLowerCase() : null;
    const { data: token, error } = await supabase.rpc("create_invitation", {
      p_workspace: workspaceId,
      p_email: email ?? "",
      p_role: inv.role,
      p_days: p.data.days,
    });
    if (error) return dbFail(error);
    const link = `${siteUrl()}/invite/${token}`;
    let emailed = false;
    if (email) {
      const inviter = escapeHtml(me?.full_name || "A colleague");
      const wsName = escapeHtml(ws?.name ?? "a workspace");
      const res = await sendEmail({
        to: email,
        subject: `${me?.full_name || "A colleague"} invited you to ${ws?.name ?? "a ResearchDesk workspace"}`,
        text: `${me?.full_name || "A colleague"} invited you to join "${ws?.name}" on ResearchDesk.\n\nAccept: ${link}\n\nThis link expires in ${p.data.days} days.`,
        html: `<p>${inviter} invited you to join <strong>${wsName}</strong> on ResearchDesk.</p><p><a href="${link}">Accept the invitation</a></p><p style="color:#8C7B70">This link expires in ${p.data.days} days.</p>`,
      });
      emailed = res.sent;
    }
    results.push({ email, link, emailed });
  }
  revalidatePath(`/w/${workspaceId}/team`);
  return ok(results);
}

export async function revokeInvitation(id: string, workspaceId: string): Promise<ActionResult> {
  const { supabase } = await authed();
  const { error } = await supabase.from("invitations").update({ revoked_at: new Date().toISOString() }).eq("id", id);
  if (error) return dbFail(error);
  revalidatePath(`/w/${workspaceId}/team`);
  return ok(null);
}

export async function acceptInvitation(token: string): Promise<ActionResult<{ workspaceId: string }>> {
  const clean = token.trim().split("/").pop() ?? "";
  if (!/^[0-9a-f]{48}$/.test(clean)) return fail("That doesn't look like a valid invitation link.");
  const { supabase, user } = await authed();
  const { data, error } = await supabase.rpc("accept_invitation", { p_token: clean });
  if (error) return dbFail(error);
  await supabase.from("profiles").update({ last_workspace_id: data }).eq("id", user.id);
  revalidatePath("/", "layout");
  return ok({ workspaceId: data });
}

export async function declineInvitation(token: string): Promise<ActionResult> {
  const { supabase } = await authed();
  const { error } = await supabase.rpc("decline_invitation", { p_token: token });
  if (error) return dbFail(error);
  return ok(null);
}

export async function respondToInvitation(id: string, accept: boolean): Promise<ActionResult<{ workspaceId: string | null }>> {
  const { supabase } = await authed();
  const { data, error } = await supabase.rpc("respond_to_invitation", { p_id: id, p_accept: accept });
  if (error) return dbFail(error);
  revalidatePath("/", "layout");
  return ok({ workspaceId: data ?? null });
}

export async function setMemberRole(workspaceId: string, userId: string, role: (typeof roles)[number]): Promise<ActionResult> {
  const { supabase } = await authed();
  const { error } = await supabase.rpc("set_member_role", { p_workspace: workspaceId, p_user: userId, p_role: role });
  if (error) return dbFail(error);
  revalidatePath(`/w/${workspaceId}/team`);
  return ok(null);
}

export async function removeMember(workspaceId: string, userId: string): Promise<ActionResult> {
  const { supabase, user } = await authed();
  const { error } = await supabase.rpc("remove_member", { p_workspace: workspaceId, p_user: userId });
  if (error) return dbFail(error);
  if (userId === user.id) {
    revalidatePath("/", "layout");
    redirect("/workspaces");
  }
  revalidatePath(`/w/${workspaceId}/team`);
  return ok(null);
}

export async function transferOwnership(workspaceId: string, userId: string): Promise<ActionResult> {
  const { supabase } = await authed();
  const { error } = await supabase.rpc("transfer_ownership", { p_workspace: workspaceId, p_new_owner: userId });
  if (error) return dbFail(error);
  revalidatePath(`/w/${workspaceId}`, "layout");
  return ok(null);
}

// ---------------------------------------------------------------------------
// Account deletion. Needs the service role to remove the auth user.
// ---------------------------------------------------------------------------
export async function deleteAccount(confirmEmail: string): Promise<ActionResult> {
  const { supabase, user } = await authed();
  if (confirmEmail.trim().toLowerCase() !== (user.email ?? "").toLowerCase()) {
    return fail("Type your email address exactly to confirm.");
  }
  const { count } = await supabase.from("workspaces").select("id", { count: "exact", head: true }).eq("owner_id", user.id);
  if ((count ?? 0) > 0) {
    return fail("You still own workspaces. Transfer ownership or delete them first.");
  }
  let admin;
  try {
    admin = createServiceClient();
  } catch {
    return fail("Account deletion isn't configured on this server. Contact the administrator.");
  }
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return fail("We couldn't delete your account. Try again.");
  await supabase.auth.signOut();
  redirect("/?account=deleted");
}
