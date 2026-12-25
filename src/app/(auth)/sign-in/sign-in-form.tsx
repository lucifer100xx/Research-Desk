"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Input, Field } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { signInAction, signInWithGoogleAction, requestOtpAction, verifyOtpAction } from "@/server/actions/auth";
import { SubmitButton, FormMessage, GoogleIcon } from "../auth-ui";
import { useI18n } from "@/components/i18n-provider";

export function SignInForm({ next, initialError, googleEnabled }: { next: string; initialError?: string; googleEnabled: boolean }) {
  const [state, action] = useActionState(signInAction, undefined);
  const [otpState, otpAction] = useActionState(requestOtpAction, undefined);
  const [verifyState, verifyAction] = useActionState(verifyOtpAction, undefined);
  const [mode, setMode] = useState<"password" | "otp">("otp");
  const { t: { auth: t } } = useI18n();
  const otpEmail = verifyState?.otpEmail ?? otpState?.otpEmail;
  return (
    <div>
      <h1 className="text-[30px] font-semibold">{t.welcomeBack}</h1>
      <p className="mt-1 text-[14px] text-muted">{t.signInSub}</p>
      <div className="mt-6 space-y-4">
        <FormMessage
          error={mode === "password" ? (state?.error ?? initialError) : (verifyState?.error ?? otpState?.error ?? initialError)}
          message={mode === "otp" ? (verifyState?.message ?? otpState?.message) : undefined}
        />
        {mode === "otp" ? (
          otpEmail ? (
            <form action={verifyAction} className="space-y-4" noValidate>
              <input type="hidden" name="next" value={next} />
              <input type="hidden" name="email" value={otpEmail} />
              <Field label={`${t.code} — ${otpEmail}`} htmlFor="code" error={verifyState?.fieldErrors?.code}>
                <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" maxLength={7} required autoFocus className="text-center text-[22px] tracking-[0.35em]" />
              </Field>
              <SubmitButton>{t.verifyCode}</SubmitButton>
              <p className="text-center text-[13.5px]">
                <a href="/sign-in" className="text-primary hover:underline">{t.useDifferentEmail}</a>
              </p>
            </form>
          ) : (
            <form action={otpAction} className="space-y-4" noValidate>
              <Field label={t.email} htmlFor="otp-email" error={otpState?.fieldErrors?.email}>
                <Input id="otp-email" name="email" type="email" autoComplete="email" required aria-invalid={!!otpState?.fieldErrors?.email} />
              </Field>
              <SubmitButton>{t.sendCode}</SubmitButton>
            </form>
          )
        ) : (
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
        )}
        <Button type="button" variant="secondary" size="lg" className="w-full" onClick={() => setMode(mode === "otp" ? "password" : "otp")}>
          {mode === "otp" ? t.passwordSignIn : t.otpSignIn}
        </Button>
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
