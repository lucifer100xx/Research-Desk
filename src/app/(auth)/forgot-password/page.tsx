"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Input, Field } from "@/components/ui/input";
import { forgotPasswordAction } from "@/server/actions/auth";
import { SubmitButton, FormMessage } from "../auth-ui";

export default function ForgotPasswordPage() {
  const [state, action] = useActionState(forgotPasswordAction, undefined);
  return (
    <div>
      <h1 className="text-[28px] font-semibold">Reset your password</h1>
      <p className="mt-1 text-[14px] text-muted">We'll email you a link to choose a new one.</p>
      <form action={action} className="mt-6 space-y-4" noValidate>
        <FormMessage error={state?.error} message={state?.message} />
        <Field label="Email" htmlFor="email" error={state?.fieldErrors?.email}>
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </Field>
        <SubmitButton>Send reset link</SubmitButton>
      </form>
      <p className="mt-6 text-center text-[13.5px] text-muted">
        <Link href="/sign-in" className="font-medium text-primary hover:underline">Back to sign in</Link>
      </p>
    </div>
  );
}
