"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { LogOut, Search, Settings, UserRound, LayoutGrid, Eye, Mail } from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { Dropdown, DropdownContent, DropdownItem, DropdownLabel, DropdownSeparator, DropdownTrigger } from "@/components/ui/dropdown";
import { Kbd } from "@/components/ui/misc";
import { signOutAction } from "@/server/actions/auth";
import type { Dictionary } from "@/lib/i18n";
import { NotificationBell } from "./notification-bell";
import { ThemeSwitcher } from "./theme-toggle";
import { LanguageSwitcher } from "./language-switcher";
import { openCommandPalette } from "./command-palette";

export function TopNav({
  t,
  profile,
  fallbackWorkspaceId,
  unread,
  isSupervisor,
  isReviewer,
}: {
  t: Dictionary;
  profile: { id: string; full_name: string; email: string | null };
  fallbackWorkspaceId: string | null;
  unread: number;
  isSupervisor: boolean;
  isReviewer: boolean;
}) {
  const params = useParams<{ workspaceId?: string }>();
  const pathname = usePathname();
  const wid = params.workspaceId ?? fallbackWorkspaceId;
  const base = wid ? `/w/${wid}` : "/workspaces";
  const links = [
    { href: base, label: t.workspace, active: wid ? pathname === base : pathname.startsWith("/workspaces") },
    { href: wid ? `${base}/library` : "/workspaces", label: t.library, active: pathname.startsWith(`${base}/library`) },
    { href: wid ? `${base}/tasks` : "/workspaces", label: t.tasks, active: pathname.startsWith(`${base}/tasks`) },
    { href: wid ? `${base}/team` : "/workspaces", label: t.team, active: pathname.startsWith(`${base}/team`) },
  ];

  return (
    <header className="no-print sticky top-0 z-30 border-b border-line bg-bg/95 backdrop-blur-sm">
      <div className="flex h-14 items-center gap-3 px-4 lg:px-6">
        <Link href={wid ? base : "/dashboard"} className="wordmark shrink-0 text-[20px] lg:text-[22px]">
          ResearchDesk
        </Link>
        <nav aria-label="Primary" className="ml-6 hidden items-center gap-1 md:flex">
          {links.map((l) => (
            <Link
              key={l.label}
              href={l.href}
              className={cn(
                "rounded-md px-3 py-1.5 text-[13.5px] text-ink/85 transition-colors hover:text-heading",
                l.active && "bg-peach-soft font-medium text-heading",
              )}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={openCommandPalette}
            className="hidden h-9 w-64 items-center gap-2 rounded-lg border border-line bg-card px-3 text-[13px] text-muted hover:border-line-strong md:flex lg:w-72"
          >
            <Search className="size-4" />
            <span className="flex-1 text-left">{t.search}</span>
            <Kbd>⌘K</Kbd>
          </button>
          <button
            type="button"
            onClick={openCommandPalette}
            aria-label={t.palette.placeholder}
            className="inline-flex size-9 items-center justify-center rounded-lg text-ink hover:bg-card-muted md:hidden"
          >
            <Search className="size-[18px]" />
          </button>
          <NotificationBell userId={profile.id} initialUnread={unread} label={t.notifications} />
          <Dropdown>
            <DropdownTrigger className="ml-1 rounded-full" aria-label={t.shell.accountMenu}>
              <Avatar id={profile.id} name={profile.full_name || profile.email} size={32} />
            </DropdownTrigger>
            <DropdownContent className="w-64">
              <div className="px-2.5 py-2">
                <p className="truncate text-[13.5px] font-medium text-heading">{profile.full_name || t.shell.yourAccount}</p>
                <p className="truncate text-[12px] text-muted">{profile.email}</p>
              </div>
              <DropdownSeparator />
              <DropdownItem asChild>
                <Link href="/settings"><UserRound /> {t.profile}</Link>
              </DropdownItem>
              <DropdownItem asChild>
                <Link href="/workspaces"><LayoutGrid /> {t.allWorkspaces}</Link>
              </DropdownItem>
              <DropdownItem asChild>
                <Link href="/invitations"><Mail /> {t.shell.invitations}</Link>
              </DropdownItem>
              {isReviewer ? (
                <DropdownItem asChild>
                  <Link href="/supervisor"><Eye /> {isSupervisor ? t.supervisorPanel : t.shell.reviewQueue}</Link>
                </DropdownItem>
              ) : null}
              {wid ? (
                <DropdownItem asChild>
                  <Link href={`/w/${wid}/settings`}><Settings /> {t.pages.settings.title}</Link>
                </DropdownItem>
              ) : null}
              <DropdownSeparator />
              <DropdownLabel>{t.shell.theme}</DropdownLabel>
              <div className="px-2 pb-2" onKeyDown={(e) => e.stopPropagation()}>
                <ThemeSwitcher />
              </div>
              <DropdownLabel>{t.shell.language}</DropdownLabel>
              <div className="px-2 pb-2" onKeyDown={(e) => e.stopPropagation()}>
                <LanguageSwitcher signedIn />
              </div>
              <DropdownSeparator />
              <DropdownItem onSelect={() => void signOutAction()}>
                <LogOut /> {t.signOut}
              </DropdownItem>
            </DropdownContent>
          </Dropdown>
        </div>
      </div>
    </header>
  );
}
