"use client";

import { useActionState, use } from "react";
import { Input, Field } from "@/components/ui/input";
import { verifyMfaAction, signOutAction } from "@/server/actions/auth";
import { SubmitButton, FormMessage } from "../../auth-ui";
import { Button } from "@/components/ui/button";

export default function MfaPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next = "" } = use(searchParams);
  const [state, action] = useActionState(verifyMfaAction, undefined);
  return (
    <div>
      <h1 className="text-[28px] font-semibold">Two-step verification</h1>
      <p className="mt-1 text-[14px] text-muted">Enter the 6-digit code from your authenticator app.</p>
      <form action={action} className="mt-6 space-y-4">
        <FormMessage error={state?.error} />
        <input type="hidden" name="next" value={next} />
        <Field label="Code" htmlFor="code">
          <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} autoFocus />
        </Field>
        <SubmitButton>Verify</SubmitButton>
      </form>
      <form action={signOutAction} className="mt-3">
        <Button type="submit" variant="ghost" className="w-full">Use a different account</Button>
      </form>
    </div>
  );
}
