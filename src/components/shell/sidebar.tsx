"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronsUpDown, Folder, PanelLeftClose, PanelLeftOpen, Plus, Star, Check, LayoutGrid, Archive } from "lucide-react";
import { cn } from "@/lib/utils";
import { Dropdown, DropdownContent, DropdownItem, DropdownLabel, DropdownSeparator, DropdownTrigger } from "@/components/ui/dropdown";
import { WORKSPACE_TYPE_LABEL, type WorkspaceType } from "@/lib/constants";
import { ROLE_LABEL, type Role } from "@/lib/permissions";
import type { Dictionary } from "@/lib/i18n";
import { workspaceNav } from "./nav-items";
import { WorkspaceIcon } from "./workspace-icon";

export type SidebarWorkspace = { id: string; name: string; type: WorkspaceType; icon: string; color: string; archived_at: string | null };

export function WorkspaceSwitcher({
  current,
  workspaces,
  role,
  compact,
  t,
}: {
  current: SidebarWorkspace;
  workspaces: (SidebarWorkspace & { role: Role })[];
  role: Role;
  compact?: boolean;
  t: Dictionary;
}) {
  return (
    <Dropdown>
      <DropdownTrigger
        className={cn(
          "flex w-full items-center gap-2.5 rounded-lg border border-transparent p-1.5 text-left hover:border-line hover:bg-card",
          compact && "justify-center",
        )}
        aria-label="Switch workspace"
      >
        <WorkspaceIcon icon={current.icon} color={current.color} size={30} />
        {!compact ? (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13.5px] font-semibold text-heading">{current.name}</span>
              <span className="block truncate text-[11.5px] text-muted">{ROLE_LABEL[role]} · {WORKSPACE_TYPE_LABEL[current.type]}</span>
            </span>
            <ChevronsUpDown className="size-4 text-muted" />
          </>
        ) : null}
      </DropdownTrigger>
      <DropdownContent align="start" className="w-72">
        <DropdownLabel>Your workspaces</DropdownLabel>
        <div className="scrollbar-thin max-h-72 overflow-y-auto">
          {workspaces.map((w) => (
            <DropdownItem key={w.id} asChild>
              <Link href={`/w/${w.id}`} className="gap-2.5">
                <WorkspaceIcon icon={w.icon} color={w.color} size={24} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{w.name}</span>
                  <span className="block text-[11px] text-muted">{ROLE_LABEL[w.role]}{w.archived_at ? " · Archived" : ""}</span>
                </span>
                {w.id === current.id ? <Check className="!text-primary" /> : null}
              </Link>
            </DropdownItem>
          ))}
        </div>
        <DropdownSeparator />
        <DropdownItem asChild>
          <Link href="/workspaces/new"><Plus /> {t.newWorkspace}</Link>
        </DropdownItem>
        <DropdownItem asChild>
          <Link href="/workspaces"><LayoutGrid /> {t.allWorkspaces}</Link>
        </DropdownItem>
      </DropdownContent>
    </Dropdown>
  );
}

export function Sidebar({
  workspace,
  workspaces,
  role,
  starred,
  folders,
  t,
}: {
  workspace: SidebarWorkspace;
  workspaces: (SidebarWorkspace & { role: Role })[];
  role: Role;
  starred: { id: string; title: string }[];
  folders: { id: string; name: string; parent_id: string | null }[];
  t: Dictionary;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restore persisted UI preference
    setCollapsed(localStorage.getItem("rd-sidebar") === "collapsed");
  }, []);
  const toggle = () => {
    setCollapsed((c) => {
      localStorage.setItem("rd-sidebar", c ? "open" : "collapsed");
      return !c;
    });
  };
  const base = `/w/${workspace.id}`;
  const nav = workspaceNav(base, t);
  const topFolders = folders.filter((f) => !f.parent_id);

  return (
    <aside
      className={cn(
        "no-print sticky top-14 hidden h-[calc(100dvh-3.5rem)] shrink-0 flex-col border-r border-line bg-sidebar transition-[width] duration-200 lg:flex",
        collapsed ? "w-[68px]" : "w-[248px]",
      )}
      aria-label="Workspace navigation"
    >
      <div className="p-3 pb-2">
        <WorkspaceSwitcher current={workspace} workspaces={workspaces} role={role} compact={collapsed} t={t} />
        {workspace.archived_at && !collapsed ? (
          <p className="mt-2 flex items-center gap-1.5 rounded-md bg-card-muted px-2 py-1 text-[11.5px] text-muted">
            <Archive className="size-3.5" /> Archived · read-only
          </p>
        ) : null}
      </div>
      <nav className="scrollbar-thin flex-1 overflow-y-auto px-3 pb-3">
        <ul className="space-y-0.5">
          {nav.map(({ href, label, icon: Icon, exact }) => {
            const active = exact ? pathname === href : pathname === href || pathname.startsWith(href + "/");
            return (
              <li key={href}>
                <Link
                  href={href}
                  title={collapsed ? label : undefined}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-[13.5px] text-ink/85 transition-colors hover:bg-card hover:text-heading",
                    active && "bg-peach-soft font-medium text-heading hover:bg-peach-soft",
                    collapsed && "justify-center px-0",
                  )}
                >
                  <Icon className={cn("size-[17px] shrink-0", active ? "text-primary" : "text-muted")} strokeWidth={1.7} />
                  {!collapsed ? <span className="truncate">{label}</span> : <span className="sr-only">{label}</span>}
                </Link>
              </li>
            );
          })}
        </ul>

        {!collapsed ? (
          <>
            <p className="mb-1 mt-6 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted">{t.starred}</p>
            {starred.length ? (
              <ul className="space-y-0.5">
                {starred.slice(0, 6).map((r) => (
                  <li key={r.id}>
                    <Link href={`${base}/library/${r.id}`} className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] text-ink/80 hover:bg-card">
                      <Star className="size-3.5 shrink-0 fill-primary/20 text-primary" />
                      <span className="truncate">{r.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-2.5 text-[12px] text-muted">Star resources to pin them here.</p>
            )}

            <p className="mb-1 mt-5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted">{t.folders}</p>
            {topFolders.length ? (
              <ul className="space-y-0.5">
                {topFolders.slice(0, 10).map((f) => (
                  <li key={f.id}>
                    <Link href={`${base}/library?folder=${f.id}`} className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] text-ink/80 hover:bg-card">
                      <Folder className="size-3.5 shrink-0 text-muted" />
                      <span className="truncate">{f.name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-2.5 text-[12px] text-muted">No folders yet.</p>
            )}
          </>
        ) : null}
      </nav>
      <div className="border-t border-line p-2">
        <button
          type="button"
          onClick={toggle}
          className={cn("flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[12.5px] text-muted hover:bg-card hover:text-ink", collapsed && "justify-center")}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <PanelLeftOpen className="size-4" /> : <><PanelLeftClose className="size-4" /> Collapse</>}
        </button>
      </div>
    </aside>
  );
}
