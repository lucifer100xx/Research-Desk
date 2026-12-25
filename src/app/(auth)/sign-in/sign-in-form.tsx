"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Input, Field } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { signInAction, signInWithGoogleAction } from "@/server/actions/auth";
import { SubmitButton, FormMessage, GoogleIcon } from "../auth-ui";
import { useI18n } from "@/components/i18n-provider";

export function SignInForm({ next, initialError, googleEnabled }: { next: string; initialError?: string; googleEnabled: boolean }) {
  const [state, action] = useActionState(signInAction, undefined);
  const { t: { auth: t } } = useI18n();
  return (
    <div>
      <h1 className="text-[30px] font-semibold">{t.welcomeBack}</h1>
      <p className="mt-1 text-[14px] text-muted">{t.signInSub}</p>
      <div className="mt-6 space-y-4">
        <FormMessage error={state?.error ?? initialError} />
        <form action={action} className="space-y-4" noValidate>
          <input type="hidden" name="next" value={next} />
          <Field label={t.email} htmlFor="email" error={state?.fieldErrors?.email}>
            <Input id="email" name="email" type="email" autoComplete="email" required aria-invalid={!!state?.fieldErrors?.email} />
          </Field>
          <Field label={t.password} htmlFor="password" error={state?.fieldErrors?.password}>
            <Input id="password" name="password" type="password" autoComplete="current-password" required />
          </Field>
          <div className="flex justify-end">
            <Link href="/forgot-password" className="text-[13px] text-primary hover:underline">{t.forgot}</Link>
          </div>
          <SubmitButton>{t.signIn}</SubmitButton>
        </form>
        {state?.otpEmail ? (
          <p className="text-center text-[13.5px]">
            <Link href={`/check-email?email=${encodeURIComponent(state.otpEmail)}`} className="font-medium text-primary hover:underline">
              {t.verifyTitle}
            </Link>
          </p>
        ) : null}
        {googleEnabled ? (
          <form action={signInWithGoogleAction}>
            <input type="hidden" name="next" value={next} />
            <Button type="submit" variant="secondary" size="lg" className="w-full"><GoogleIcon /> {t.google}</Button>
          </form>
        ) : null}
        <p className="text-center text-[13.5px] text-muted">
          {t.newHere} <Link href="/sign-up" className="font-medium text-primary hover:underline">{t.createAccount}</Link>
        </p>
      </div>
    </div>
  );
}
