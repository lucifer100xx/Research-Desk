"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Input, Field } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { signUpAction, signInWithGoogleAction } from "@/server/actions/auth";
import { SubmitButton, FormMessage, GoogleIcon } from "../auth-ui";

export default function SignUpPage() {
  const [state, action] = useActionState(signUpAction, undefined);
  const googleEnabled = process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === "true";
  return (
    <div>
      <h1 className="text-[30px] font-semibold">Create your account</h1>
      <p className="mt-1 text-[14px] text-muted">Start a research workspace for yourself or your team.</p>
      <div className="mt-6 space-y-4">
        <FormMessage error={state?.error} />
        <form action={action} className="space-y-4" noValidate>
          <Field label="Full name" htmlFor="fullName" error={state?.fieldErrors?.fullName}>
            <Input id="fullName" name="fullName" autoComplete="name" required />
          </Field>
          <Field label="Email" htmlFor="email" error={state?.fieldErrors?.email}>
            <Input id="email" name="email" type="email" autoComplete="email" required />
          </Field>
          <Field label="Password" htmlFor="password" hint="At least 8 characters." error={state?.fieldErrors?.password}>
            <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} />
          </Field>
          <SubmitButton>Create account</SubmitButton>
        </form>
        {googleEnabled ? (
          <form action={signInWithGoogleAction}>
            <input type="hidden" name="next" value="/onboarding" />
            <Button type="submit" variant="secondary" size="lg" className="w-full"><GoogleIcon /> Continue with Google</Button>
          </form>
        ) : null}
        <p className="text-[12.5px] text-muted">
          By creating an account you agree to the <Link href="/terms" className="underline">terms</Link> and{" "}
          <Link href="/privacy" className="underline">privacy policy</Link>.
        </p>
        <p className="text-center text-[13.5px] text-muted">
          Already have an account? <Link href="/sign-in" className="font-medium text-primary hover:underline">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
