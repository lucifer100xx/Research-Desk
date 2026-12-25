"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Input, Field } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { signUpAction, signInWithGoogleAction, verifySignupOtpAction, resendConfirmationAction } from "@/server/actions/auth";
import { SubmitButton, FormMessage, GoogleIcon } from "../auth-ui";
import { useI18n } from "@/components/i18n-provider";

export default function SignUpPage() {
  const [state, action] = useActionState(signUpAction, undefined);
  const [verifyState, verifyAction] = useActionState(verifySignupOtpAction, undefined);
  const [resendState, resendAction] = useActionState(resendConfirmationAction, undefined);
  const { t: { auth: t } } = useI18n();
  const googleEnabled = process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === "true";
  const otpEmail = verifyState?.otpEmail ?? resendState?.otpEmail ?? state?.otpEmail;

  if (otpEmail) {
    return (
      <div>
        <h1 className="text-[30px] font-semibold">{t.verifyTitle}</h1>
        <p className="mt-1 text-[14px] text-muted">{t.verifySub} <span className="font-medium text-ink">{otpEmail}</span></p>
        <div className="mt-6 space-y-4">
          <FormMessage error={verifyState?.error ?? resendState?.error} message={verifyState?.message ?? resendState?.message ?? state?.message} />
          <form action={verifyAction} className="space-y-4" noValidate>
            <input type="hidden" name="email" value={otpEmail} />
            <Field label={t.code} htmlFor="code" error={verifyState?.fieldErrors?.code}>
              <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" maxLength={7} required autoFocus className="text-center text-[22px] tracking-[0.35em]" />
            </Field>
            <SubmitButton>{t.verifyCode}</SubmitButton>
          </form>
          <form action={resendAction}>
            <input type="hidden" name="email" value={otpEmail} />
            <Button type="submit" variant="secondary" size="lg" className="w-full">{t.resendCode}</Button>
          </form>
          <p className="text-center text-[13.5px] text-muted">
            {t.haveAccount} <Link href="/sign-in" className="font-medium text-primary hover:underline">{t.signIn}</Link>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-[30px] font-semibold">{t.signUpTitle}</h1>
      <p className="mt-1 text-[14px] text-muted">{t.signUpSub}</p>
      <div className="mt-6 space-y-4">
        <FormMessage error={state?.error} />
        <form action={action} className="space-y-4" noValidate>
          <Field label={t.fullName} htmlFor="fullName" error={state?.fieldErrors?.fullName}>
            <Input id="fullName" name="fullName" autoComplete="name" required />
          </Field>
          <Field label={t.email} htmlFor="email" error={state?.fieldErrors?.email}>
            <Input id="email" name="email" type="email" autoComplete="email" required />
          </Field>
          <Field label={t.password} htmlFor="password" hint={t.passwordHint} error={state?.fieldErrors?.password}>
            <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} />
          </Field>
          <SubmitButton>{t.createAccountButton}</SubmitButton>
        </form>
        {googleEnabled ? (
          <form action={signInWithGoogleAction}>
            <input type="hidden" name="next" value="/onboarding" />
            <Button type="submit" variant="secondary" size="lg" className="w-full"><GoogleIcon /> {t.google}</Button>
          </form>
        ) : null}
        <p className="text-[12.5px] text-muted">
          {t.agreeBefore}<Link href="/terms" className="underline">{t.terms}</Link>{t.agreeAnd}
          <Link href="/privacy" className="underline">{t.privacy}</Link>{t.agreeAfter}
        </p>
        <p className="text-center text-[13.5px] text-muted">
          {t.haveAccount} <Link href="/sign-in" className="font-medium text-primary hover:underline">{t.signIn}</Link>
        </p>
      </div>
    </div>
  );
}
