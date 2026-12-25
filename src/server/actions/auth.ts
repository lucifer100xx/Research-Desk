"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { z } from "zod";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/safe-next";
import { siteUrl } from "@/lib/utils";

export type AuthState =
  | { error?: string; message?: string; fieldErrors?: Record<string, string[] | undefined>; otpEmail?: string }
  | undefined;

const email = z.email("Enter a valid email address").transform((v) => v.trim().toLowerCase());
const password = z.string().min(8, "Use at least 8 characters").max(72, "Use 72 characters or fewer");

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "http";
  return host ? `${proto}://${host}` : siteUrl();
}

export async function signInAction(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = z.object({ email, password: z.string().min(1, "Enter your password") }).safeParse({
    email: form.get("email"),
    password: form.get("password"),
  });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.code === "email_not_confirmed") {
      return { error: "Confirm your email first. We sent a link when you signed up." };
    }
    return { error: "That email and password don't match an account." };
  }
  // Second factor required?
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  const next = safeNext(String(form.get("next") ?? ""));
  if (aal && aal.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
    redirect(`/sign-in/mfa?next=${encodeURIComponent(next)}`);
  }
  redirect(next);
}

/** Email a 6-digit one-time code for passwordless sign-in. */
export async function requestOtpAction(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = z.object({ email }).safeParse({ email: form.get("email") });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: { shouldCreateUser: false },
  });
  if (error) {
    if (error.code === "over_email_send_rate_limit" || error.status === 429) {
      return { error: "Too many codes requested. Wait a minute and try again." };
    }
    // Same response whether or not the account exists, so emails can't be probed.
    return { otpEmail: parsed.data.email, message: "If that account exists, a 6-digit code is on its way." };
  }
  return { otpEmail: parsed.data.email, message: "We emailed you a 6-digit code. It expires in 10 minutes." };
}

export async function verifyOtpAction(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = z
    .object({ email, code: z.string().transform((v) => v.replace(/\s/g, "")).pipe(z.string().regex(/^\d{6}$/, "Enter the 6-digit code")) })
    .safeParse({ email: form.get("email"), code: form.get("code") });
  if (!parsed.success) {
    return { otpEmail: String(form.get("email") ?? ""), fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email: parsed.data.email, token: parsed.data.code, type: "email" });
  if (error) return { otpEmail: parsed.data.email, error: "That code didn't work. Check it or request a new one." };
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  const next = safeNext(String(form.get("next") ?? ""));
  if (aal && aal.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
    redirect(`/sign-in/mfa?next=${encodeURIComponent(next)}`);
  }
  redirect(next);
}

export async function signUpAction(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = z
    .object({ fullName: z.string().trim().min(2, "Enter your name").max(120), email, password })
    .safeParse({ fullName: form.get("fullName"), email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName },
      emailRedirectTo: `${await origin()}/auth/callback?next=/onboarding`,
    },
  });
  if (error) {
    if (error.code === "weak_password") return { fieldErrors: { password: [error.message] } };
    if (error.code === "user_already_exists") return { error: "An account with that email already exists. Sign in instead." };
    return { error: error.message };
  }
  if (data.session) redirect("/onboarding");
  redirect(`/check-email?email=${encodeURIComponent(parsed.data.email)}`);
}

export async function forgotPasswordAction(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = z.object({ email }).safeParse({ email: form.get("email") });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${await origin()}/auth/callback?next=/reset-password`,
  });
  // Same response whether or not the account exists.
  return { message: "If an account exists for that email, a reset link is on its way." };
}

export async function resetPasswordAction(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = z
    .object({ password, confirm: z.string() })
    .refine((v) => v.password === v.confirm, { message: "Passwords don't match", path: ["confirm"] })
    .safeParse({ password: form.get("password"), confirm: form.get("confirm") });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { error: "Your reset link has expired. Request a new one." };
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: error.message };
  redirect("/dashboard?password=updated");
}

export async function resendConfirmationAction(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = z.object({ email }).safeParse({ email: form.get("email") });
  if (!parsed.success) return { error: "Enter a valid email address." };
  const supabase = await createClient();
  await supabase.auth.resend({
    type: "signup",
    email: parsed.data.email,
    options: { emailRedirectTo: `${await origin()}/auth/callback?next=/onboarding` },
  });
  return { message: "If that account is waiting for confirmation, we've sent a new link." };
}

export async function signInWithGoogleAction(form: FormData) {
  const supabase = await createClient();
  const next = safeNext(String(form.get("next") ?? ""));
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${await origin()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error || !data.url) redirect("/sign-in?error=oauth");
  redirect(data.url);
}

export async function verifyMfaAction(_: AuthState, form: FormData): Promise<AuthState> {
  const code = String(form.get("code") ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { error: "Enter the 6-digit code from your authenticator app." };
  const supabase = await createClient();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const factor = factors?.totp.find((f) => f.status === "verified");
  if (!factor) redirect("/dashboard");
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
  if (error) return { error: "That code didn't work. Check your app and try again." };
  redirect(safeNext(String(form.get("next") ?? "")));
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

/**
 * Change the password of a signed-in user. The current password is checked with a
 * throwaway client that keeps no session, so the user's own cookies are untouched.
 */
export async function changePasswordAction(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = z
    .object({ current: z.string().min(1, "Enter your current password"), password, confirm: z.string() })
    .refine((v) => v.password === v.confirm, { message: "Passwords don't match", path: ["confirm"] })
    .refine((v) => v.password !== v.current, { message: "Pick a password you haven't used here", path: ["password"] })
    .safeParse({ current: form.get("current"), password: form.get("password"), confirm: form.get("confirm") });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user?.email) return { error: "Sign in again to change your password." };

  const checker = createPlainClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { error: wrong } = await checker.auth.signInWithPassword({ email: data.user.email, password: parsed.data.current });
  if (wrong) return { fieldErrors: { current: ["That isn't your current password"] } };
  await checker.auth.signOut({ scope: "local" });

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: error.message };
  return { message: "Password updated." };
}

export async function signOutOtherSessionsAction(): Promise<AuthState> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: "others" });
  if (error) return { error: "We couldn't sign out your other sessions. Try again." };
  return { message: "Signed out everywhere else." };
}
