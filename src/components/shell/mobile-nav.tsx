"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useState } from "react";
import { Home, Library, ListChecks, Users, MoreHorizontal, Plus } from "lucide-react";
import { Dialog as D } from "radix-ui";
import { cn } from "@/lib/utils";
import type { Dictionary } from "@/lib/i18n";
import { workspaceNav } from "./nav-items";

export function MobileNav({ t, canAdd }: { t: Dictionary; canAdd: boolean }) {
  const { workspaceId } = useParams<{ workspaceId?: string }>();
  const pathname = usePathname();
  const [more, setMore] = useState(false);
  if (!workspaceId) return null;
  const base = `/w/${workspaceId}`;
  const items = [
    { href: base, label: t.home, icon: Home, exact: true },
    { href: `${base}/library`, label: t.library, icon: Library },
    { href: `${base}/tasks`, label: t.tasks, icon: ListChecks },
    { href: `${base}/team`, label: t.team, icon: Users },
  ];
  const showFab = canAdd && !pathname.includes("/library/new") && !/\/notes\/[^/]+$/.test(pathname);

  return (
    <>
      {showFab ? (
        <Link
          href={`${base}/library/new`}
          aria-label={t.addResource}
          className="no-print fixed bottom-[76px] right-4 z-30 inline-flex size-13 items-center justify-center rounded-full bg-primary text-white shadow-lg hover:bg-primary-hover lg:hidden"
          style={{ width: 52, height: 52 }}
        >
          <Plus className="size-6" />
        </Link>
      ) : null}
      <nav
        aria-label="Mobile"
        className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm lg:hidden"
      >
        <ul className="grid grid-cols-5">
          {items.map(({ href, label, icon: Icon, exact }) => {
            const active = exact ? pathname === href : pathname.startsWith(href);
            return (
              <li key={href}>
                <Link href={href} className={cn("flex h-14 flex-col items-center justify-center gap-0.5 text-[11px]", active ? "text-primary" : "text-muted")}>
                  <Icon className="size-5" strokeWidth={active ? 2 : 1.7} />
                  {label}
                </Link>
              </li>
            );
          })}
          <li>
            <D.Root open={more} onOpenChange={setMore}>
              <D.Trigger className="flex h-14 w-full flex-col items-center justify-center gap-0.5 text-[11px] text-muted">
                <MoreHorizontal className="size-5" strokeWidth={1.7} />
                {t.more}
              </D.Trigger>
              <D.Portal>
                <D.Overlay className="fixed inset-0 z-40 bg-[#2a1f19]/35" />
                <D.Content className="fixed inset-x-0 bottom-0 z-50 rounded-t-2xl border-t border-line bg-card pb-[calc(env(safe-area-inset-bottom)+12px)] focus:outline-none">
                  <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-line" />
                  <D.Title className="px-5 pt-3 font-serif text-[17px] font-semibold text-heading">{t.workspace}</D.Title>
                  <D.Description className="sr-only">All workspace sections</D.Description>
                  <ul className="grid grid-cols-3 gap-2 p-4">
                    {workspaceNav(base, t).map(({ href, label, icon: Icon }) => (
                      <li key={href}>
                        <Link
                          href={href}
                          onClick={() => setMore(false)}
                          className="flex flex-col items-center gap-1.5 rounded-xl border border-line bg-bg px-2 py-3 text-center text-[12px] text-ink"
                        >
                          <Icon className="size-5 text-primary" strokeWidth={1.7} />
                          {label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </D.Content>
              </D.Portal>
            </D.Root>
          </li>
        </ul>
      </nav>
    </>
  );
}
