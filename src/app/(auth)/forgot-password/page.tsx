"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Input, Field } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { forgotPasswordAction, verifyRecoveryOtpAction } from "@/server/actions/auth";
import { SubmitButton, FormMessage } from "../auth-ui";

export default function ForgotPasswordPage() {
  const [state, action] = useActionState(forgotPasswordAction, undefined);
  const [verifyState, verifyAction] = useActionState(verifyRecoveryOtpAction, undefined);
  const otpEmail = verifyState?.otpEmail ?? state?.otpEmail;
  return (
    <div>
      <h1 className="text-[28px] font-semibold">Reset your password</h1>
      <p className="mt-1 text-[14px] text-muted">
        {otpEmail ? <>Enter the 6-digit code we emailed to <span className="font-medium text-ink">{otpEmail}</span>.</> : "We'll email you a 6-digit code to choose a new one."}
      </p>
      <div className="mt-6 space-y-4">
        <FormMessage error={verifyState?.error ?? state?.error} message={verifyState?.message ?? state?.message} />
        {otpEmail ? (
          <>
            <form action={verifyAction} className="space-y-4" noValidate>
              <input type="hidden" name="email" value={otpEmail} />
              <Field label="6-digit code" htmlFor="code" error={verifyState?.fieldErrors?.code}>
                <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" maxLength={7} required autoFocus className="text-center text-[22px] tracking-[0.35em]" />
              </Field>
              <SubmitButton>Verify code</SubmitButton>
            </form>
            <form action={action}>
              <input type="hidden" name="email" value={otpEmail} />
              <Button type="submit" variant="secondary" size="lg" className="w-full">Send a new code</Button>
            </form>
          </>
        ) : (
          <form action={action} className="space-y-4" noValidate>
            <Field label="Email" htmlFor="email" error={state?.fieldErrors?.email}>
              <Input id="email" name="email" type="email" autoComplete="email" required />
            </Field>
            <SubmitButton>Send code</SubmitButton>
          </form>
        )}
      </div>
      <p className="mt-6 text-center text-[13.5px] text-muted">
        <Link href="/sign-in" className="font-medium text-primary hover:underline">Back to sign in</Link>
      </p>
    </div>
  );
}
