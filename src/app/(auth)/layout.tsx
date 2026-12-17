import Link from "next/link";
import { NotebookIllustration } from "@/components/illustrations";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh md:grid-cols-[1fr_1.05fr]">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Link href="/" className="wordmark text-[22px]">ResearchDesk</Link>
        <div className="flex flex-1 items-center">
          <div className="w-full max-w-sm py-10">{children}</div>
        </div>
      </div>
      <aside className="relative hidden flex-col justify-center overflow-hidden border-l border-line bg-sidebar px-12 md:flex">
        <div className="absolute right-[-80px] top-[-80px] size-80 rounded-full bg-peach-soft" aria-hidden="true" />
        <div className="relative max-w-md">
          <p className="eyebrow">Your research workspace</p>
          <p className="mt-3 font-serif text-[34px] font-semibold leading-tight text-heading">Ideas grow together.</p>
          <p className="mt-3 text-[15px] text-muted">Collect knowledge, connect insights, discover more.</p>
          <NotebookIllustration className="mt-10 w-full max-w-sm" />
        </div>
      </aside>
    </div>
  );
}
