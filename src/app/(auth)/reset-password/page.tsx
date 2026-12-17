"use client";

import { useActionState } from "react";
import { Input, Field } from "@/components/ui/input";
import { resetPasswordAction } from "@/server/actions/auth";
import { SubmitButton, FormMessage } from "../auth-ui";

export default function ResetPasswordPage() {
  const [state, action] = useActionState(resetPasswordAction, undefined);
  return (
    <div>
      <h1 className="text-[28px] font-semibold">Choose a new password</h1>
      <form action={action} className="mt-6 space-y-4" noValidate>
        <FormMessage error={state?.error} />
        <Field label="New password" htmlFor="password" hint="At least 8 characters." error={state?.fieldErrors?.password}>
          <Input id="password" name="password" type="password" autoComplete="new-password" required />
        </Field>
        <Field label="Confirm password" htmlFor="confirm" error={state?.fieldErrors?.confirm}>
          <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
        </Field>
        <SubmitButton>Update password</SubmitButton>
      </form>
    </div>
  );
}
