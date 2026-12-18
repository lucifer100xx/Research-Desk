"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n-provider";
import { updatePreferences } from "@/server/actions/workspace";
import type { Locale } from "@/lib/i18n";

const OPTIONS: { value: Locale; label: string; lang: string }[] = [
  { value: "en", label: "English", lang: "en" },
  { value: "bn", label: "বাংলা", lang: "bn" },
];

/** Signed-in people keep the choice on their profile; everyone gets the cookie so signed-out pages follow it too. */
export function LanguageSwitcher({ signedIn, className }: { signedIn: boolean; className?: string }) {
  const { locale, t } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();

  function choose(next: Locale) {
    if (next === locale || pending) return;
    start(async () => {
      if (signedIn) {
        const r = await updatePreferences({ locale: next });
        if (!r.ok) return void toast.error(r.error);
      }
      document.cookie = `rd-locale=${next}; path=/; max-age=31536000; samesite=lax`;
      router.refresh();
    });
  }

  return (
    <div role="radiogroup" aria-label={t.shell.language} className={cn("inline-flex rounded-lg border border-line bg-card-muted p-0.5", pending && "opacity-70", className)}>
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          lang={o.lang}
          aria-checked={locale === o.value}
          disabled={pending}
          onClick={() => choose(o.value)}
          className={cn(
            "rounded-md px-2.5 py-1 text-[12.5px] transition-colors",
            locale === o.value ? "bg-card text-heading shadow-sm" : "text-muted hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
