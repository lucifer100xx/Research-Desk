import type { Metadata } from "next";
import { SignInForm } from "./sign-in-form";
import { getDict } from "@/server/session";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const [sp, t] = await Promise.all([searchParams, getDict()]);
  const linkError = sp.error === "link" ? t.auth.linkError : sp.error === "oauth" ? t.auth.oauthError : undefined;
  return <SignInForm next={sp.next ?? ""} initialError={linkError} googleEnabled={process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === "true"} />;
}
