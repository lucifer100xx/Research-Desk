import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Users, BookOpen, Archive } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getDict, getLocale, listMyWorkspaces } from "@/server/session";
import { fmt, num, plural } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { WorkspaceIcon } from "@/components/shell/workspace-icon";
import { formatDate, timeAgo } from "@/lib/utils";

export const metadata: Metadata = { title: "Workspaces" };

export default async function WorkspacesPage() {
  const [workspaces, t, locale] = await Promise.all([listMyWorkspaces(), getDict(), getLocale()]);
  const tx = t.pages.workspaces;
  const supabase = await createClient();
  const ids = workspaces.map((w) => w.id);
  const [{ data: members }, { data: resources }] = ids.length
    ? await Promise.all([
        supabase.from("workspace_members").select("workspace_id").in("workspace_id", ids),
        supabase.from("resources").select("workspace_id").in("workspace_id", ids).is("deleted_at", null),
      ])
    : [{ data: [] }, { data: [] }];
  const count = (rows: { workspace_id: string }[] | null, id: string) => (rows ?? []).filter((r) => r.workspace_id === id).length;
  const active = workspaces.filter((w) => !w.archived_at);
  const archived = workspaces.filter((w) => w.archived_at);

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <PageHeader
        title={tx.title}
        description={tx.description}
        actions={<Button asChild><Link href="/workspaces/new"><Plus /> {t.newWorkspace}</Link></Button>}
      />
      {workspaces.length === 0 ? (
        <EmptyState icon={<BookOpen />} title={tx.emptyTitle} description={tx.emptyDescription} action={<Button asChild><Link href="/workspaces/new">{tx.create}</Link></Button>} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[...active, ...archived].map((w) => (
            <Link key={w.id} href={`/w/${w.id}`} className="group">
              <Card className="h-full p-5 transition-colors group-hover:border-line-strong">
                <div className="flex items-start justify-between">
                  <WorkspaceIcon icon={w.icon} color={w.color} size={40} />
                  {w.archived_at ? <Badge><Archive className="size-3" /> {t.common.archived}</Badge> : <Badge tone="primary">{t.role[w.role]}</Badge>}
                </div>
                <h2 className="mt-3 text-[17px] font-semibold">{w.name}</h2>
                <p className="text-[12.5px] text-muted">{t.workspaceType[w.type]}</p>
                <div className="mt-4 flex items-center gap-4 text-[12.5px] text-muted">
                  <span className="flex items-center gap-1"><Users className="size-3.5" /> {num(count(members, w.id), locale)}</span>
                  <span className="flex items-center gap-1"><BookOpen className="size-3.5" /> {plural(t.common.resourcesCount, count(resources, w.id), locale)}</span>
                </div>
                <p className="mt-2 text-[12px] text-muted">
                  {w.deadline ? `${fmt(t.common.due, { date: formatDate(w.deadline, undefined, locale) })} · ` : ""}{fmt(t.common.updated, { when: timeAgo(w.updated_at, locale) })}
                </p>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
