"use client";

import Link from "next/link";
import { use, useActionState } from "react";
import { MailCheck } from "lucide-react";
import { resendConfirmationAction } from "@/server/actions/auth";
import { FormMessage, SubmitButton } from "../auth-ui";

export default function CheckEmailPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email = "" } = use(searchParams);
  const [state, action] = useActionState(resendConfirmationAction, undefined);
  return (
    <div>
      <MailCheck className="size-9 text-primary" strokeWidth={1.5} />
      <h1 className="mt-4 text-[28px] font-semibold">Check your email</h1>
      <p className="mt-2 text-[14.5px] text-muted">
        We sent a confirmation link{email ? <> to <span className="font-medium text-ink">{email}</span></> : null}. Open it to
        finish setting up your account.
      </p>
      <form action={action} className="mt-6 space-y-3">
        <FormMessage error={state?.error} message={state?.message} />
        <input type="hidden" name="email" value={email} />
        <SubmitButton>Send the link again</SubmitButton>
      </form>
      <p className="mt-6 text-center text-[13.5px] text-muted">
        Confirmed already? <Link href="/sign-in" className="font-medium text-primary hover:underline">Sign in</Link>
      </p>
    </div>
  );
}
