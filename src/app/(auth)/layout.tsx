import Link from "next/link";
import { NotebookIllustration } from "@/components/illustrations";
import { LanguageSwitcher } from "@/components/shell/language-switcher";
import { ExploreMoreProductsLink, ZeroConflictProductLink } from "@/components/shell/zero-conflict";
import { getDict } from "@/server/session";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const t = await getDict();
  return (
    <div className="grid min-h-dvh md:grid-cols-[1fr_1.05fr]">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <div className="flex items-center justify-between gap-4">
          <Link href="/" className="wordmark text-[22px]">ResearchDesk</Link>
          <LanguageSwitcher signedIn={false} />
        </div>
        <div className="flex flex-1 items-center">
          <div className="w-full max-w-sm py-10">{children}</div>
        </div>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-4 text-[12.5px] text-muted">
          <ZeroConflictProductLink />
          <span aria-hidden="true">·</span>
          <ExploreMoreProductsLink className="font-medium" />
        </p>
      </div>
      <aside className="relative hidden flex-col justify-center overflow-hidden border-l border-line bg-sidebar px-12 md:flex">
        <div className="absolute right-[-80px] top-[-80px] size-80 rounded-full bg-peach-soft" aria-hidden="true" />
        <div className="relative max-w-md">
          <p className="eyebrow">{t.overviewPage.eyebrow}</p>
          <p className="mt-3 font-serif text-[34px] font-semibold leading-tight text-heading">{t.auth.tagline}</p>
          <p className="mt-3 text-[15px] text-muted">{t.auth.taglineSub}</p>
          <NotebookIllustration className="mt-10 w-full max-w-sm" />
        </div>
      </aside>
    </div>
  );
}
