import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getUser } from "@/server/session";

export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  return (
    <div className="min-h-dvh bg-bg">
      <header className="sticky top-0 z-40 border-b border-line/70 bg-bg/90 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Link href="/" className="wordmark text-[22px]">
            ResearchDesk
          </Link>
          <nav className="hidden items-center gap-7 text-[14px] text-ink md:flex" aria-label="Main">
            <Link href="/#features" className="hover:text-primary">Features</Link>
            <Link href="/#how-it-works" className="hover:text-primary">How it works</Link>
            <Link href="/#use-cases" className="hover:text-primary">Use cases</Link>
            <Link href="/#security" className="hover:text-primary">Privacy</Link>
            <Link href="/#faq" className="hover:text-primary">FAQ</Link>
          </nav>
          <div className="flex items-center gap-2">
            {user ? (
              <Button asChild size="sm">
                <Link href="/dashboard">Open workspace</Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/sign-in">Sign in</Link>
                </Button>
                <Button asChild size="sm">
                  <Link href="/sign-up">Get started</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>
      <main>{children}</main>
      <footer className="border-t border-line bg-sidebar">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-12 sm:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <p className="wordmark text-[22px]">ResearchDesk</p>
            <p className="mt-2 max-w-xs text-[13.5px] text-muted">Collect. Collaborate. Discover. A shared desk for research teams, thesis groups and their supervisors.</p>
          </div>
          <div>
            <p className="mb-2 text-[13px] font-semibold text-heading">Product</p>
            <ul className="space-y-1.5 text-[13.5px] text-muted">
              <li><Link href="/#features" className="hover:text-ink">Features</Link></li>
              <li><Link href="/#how-it-works" className="hover:text-ink">How it works</Link></li>
              <li><Link href="/sign-up" className="hover:text-ink">Create an account</Link></li>
            </ul>
          </div>
          <div>
            <p className="mb-2 text-[13px] font-semibold text-heading">Company</p>
            <ul className="space-y-1.5 text-[13.5px] text-muted">
              <li><Link href="/about" className="hover:text-ink">About</Link></li>
              <li><Link href="/privacy" className="hover:text-ink">Privacy</Link></li>
              <li><Link href="/terms" className="hover:text-ink">Terms</Link></li>
              <li><Link href="/contact" className="hover:text-ink">Contact</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-line py-5 text-center text-[12.5px] text-muted">© {new Date().getFullYear()} ResearchDesk</div>
      </footer>
    </div>
  );
}
