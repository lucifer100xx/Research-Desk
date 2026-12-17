import type { Metadata } from "next";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;
  const linkError = sp.error === "link" ? "That link is invalid or has expired. Request a new one." : sp.error === "oauth" ? "Google sign-in didn't complete. Try again." : undefined;
  return <SignInForm next={sp.next ?? ""} initialError={linkError} googleEnabled={process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === "true"} />;
}
