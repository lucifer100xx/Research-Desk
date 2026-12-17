import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Users, BookOpen, Archive } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { listMyWorkspaces } from "@/server/session";
import { Button } from "@/components/ui/button";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { WorkspaceIcon } from "@/components/shell/workspace-icon";
import { WORKSPACE_TYPE_LABEL } from "@/lib/constants";
import { ROLE_LABEL } from "@/lib/permissions";
import { formatDate, timeAgo } from "@/lib/utils";

export const metadata: Metadata = { title: "Workspaces" };

export default async function WorkspacesPage() {
  const workspaces = await listMyWorkspaces();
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
        title="Your workspaces"
        description="Each workspace keeps one research project's resources, people and progress separate."
        actions={<Button asChild><Link href="/workspaces/new"><Plus /> New workspace</Link></Button>}
      />
      {workspaces.length === 0 ? (
        <EmptyState icon={<BookOpen />} title="No workspaces yet" description="Create one for your thesis, a group assignment or your own reading." action={<Button asChild><Link href="/workspaces/new">Create a workspace</Link></Button>} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[...active, ...archived].map((w) => (
            <Link key={w.id} href={`/w/${w.id}`} className="group">
              <Card className="h-full p-5 transition-colors group-hover:border-line-strong">
                <div className="flex items-start justify-between">
                  <WorkspaceIcon icon={w.icon} color={w.color} size={40} />
                  {w.archived_at ? <Badge><Archive className="size-3" /> Archived</Badge> : <Badge tone="primary">{ROLE_LABEL[w.role]}</Badge>}
                </div>
                <h2 className="mt-3 text-[17px] font-semibold">{w.name}</h2>
                <p className="text-[12.5px] text-muted">{WORKSPACE_TYPE_LABEL[w.type]}</p>
                <div className="mt-4 flex items-center gap-4 text-[12.5px] text-muted">
                  <span className="flex items-center gap-1"><Users className="size-3.5" /> {count(members, w.id)}</span>
                  <span className="flex items-center gap-1"><BookOpen className="size-3.5" /> {count(resources, w.id)} resources</span>
                </div>
                <p className="mt-2 text-[12px] text-muted">
                  {w.deadline ? `Due ${formatDate(w.deadline)} · ` : ""}Updated {timeAgo(w.updated_at)}
                </p>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
