"use client";

import Link from "next/link";
import { use, useActionState } from "react";
import { MailCheck } from "lucide-react";
import { Input, Field } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { resendConfirmationAction, verifySignupOtpAction } from "@/server/actions/auth";
import { FormMessage, SubmitButton } from "../auth-ui";

export default function CheckEmailPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email = "" } = use(searchParams);
  const [state, action] = useActionState(resendConfirmationAction, undefined);
  const [verifyState, verifyAction] = useActionState(verifySignupOtpAction, undefined);
  return (
    <div>
      <MailCheck className="size-9 text-primary" strokeWidth={1.5} />
      <h1 className="mt-4 text-[28px] font-semibold">Verify your email</h1>
      <p className="mt-2 text-[14.5px] text-muted">
        Enter the 6-digit code we sent{email ? <> to <span className="font-medium text-ink">{email}</span></> : null} to finish
        setting up your account.
      </p>
      <div className="mt-6 space-y-4">
        <FormMessage error={verifyState?.error ?? state?.error} message={verifyState?.message ?? state?.message} />
        <form action={verifyAction} className="space-y-4" noValidate>
          <input type="hidden" name="email" value={email} />
          <Field label="6-digit code" htmlFor="code" error={verifyState?.fieldErrors?.code}>
            <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" maxLength={7} required autoFocus className="text-center text-[22px] tracking-[0.35em]" />
          </Field>
          <SubmitButton>Verify</SubmitButton>
        </form>
        <form action={action}>
          <input type="hidden" name="email" value={email} />
          <Button type="submit" variant="secondary" size="lg" className="w-full">Send a new code</Button>
        </form>
      </div>
      <p className="mt-6 text-center text-[13.5px] text-muted">
        Verified already? <Link href="/sign-in" className="font-medium text-primary hover:underline">Sign in</Link>
      </p>
    </div>
  );
}
