import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getWorkspaceContext, isUuid } from "@/server/session";
import { getPeopleMap } from "@/server/queries";
import { ROLE_LABEL } from "@/lib/permissions";
import { RESOURCE_TYPES, TASK_STATUS } from "@/lib/constants";
import { daysAgoIso, formatDate } from "@/lib/utils";
import { Card, CardBody } from "@/components/ui/card";
import { Avatar } from "@/components/ui/avatar";
import { Stat } from "@/components/ui/misc";
import { FindingStatusBadge } from "@/components/ui/status";
import { ActivityFeed } from "@/components/workspace/activity-feed";
import { ActivityChart } from "@/components/team/activity-chart";

export const metadata: Metadata = { title: "Contributions" };

export default async function MemberPage({ params }: { params: Promise<{ workspaceId: string; userId: string }> }) {
  const { workspaceId, userId } = await params;
  if (!isUuid(userId)) notFound();
  const { supabase } = await getWorkspaceContext(workspaceId);
  const { data: all } = await supabase.rpc("member_contributions", { p_workspace: workspaceId });
  const m = (all ?? []).find((x) => x.user_id === userId);
  if (!m) notFound();

  const [{ data: weeks }, { data: activity }, { data: tasks }, { data: findings }, { data: profile }, people] = await Promise.all([
    supabase.rpc("activity_by_week", { p_workspace: workspaceId, p_weeks: 12, p_user: userId }),
    supabase.from("activity_log").select("*").eq("workspace_id", workspaceId).eq("actor_id", userId).order("created_at", { ascending: false }).limit(20),
    supabase.from("tasks").select("id, title, status, due_date, task_assignees!inner(user_id)").eq("workspace_id", workspaceId).eq("task_assignees.user_id", userId).neq("status", "completed").order("due_date", { ascending: true, nullsFirst: false }).limit(10),
    supabase.from("findings").select("id, title, status, updated_at").eq("workspace_id", workspaceId).eq("contributor_id", userId).order("updated_at", { ascending: false }).limit(8),
    supabase.from("profiles").select("institution, department, bio").eq("id", userId).maybeSingle(),
    getPeopleMap(workspaceId),
  ]);
  const name = m.full_name || m.email || "Member";
  const types = Object.entries((m.resource_types ?? {}) as Record<string, number>).sort((a, b) => b[1] - a[1]);
  const base = `/w/${workspaceId}`;
  const today = daysAgoIso(0).slice(0, 10);

  return (
    <div className="mx-auto max-w-6xl">
      <nav aria-label="Breadcrumb" className="mb-3 text-[12.5px] text-muted">
        <Link href={`${base}/team`} className="hover:text-ink">Team Members</Link>
      </nav>
      <header className="mb-6 flex items-center gap-4">
        <Avatar id={userId} name={name} size={56} />
        <div className="min-w-0">
          <h1 className="text-[26px] font-semibold leading-tight">{name}</h1>
          <p className="text-[13px] text-muted">{[ROLE_LABEL[m.role], profile?.institution, profile?.department].filter(Boolean).join(" · ")} · joined {formatDate(m.joined_at)}</p>
          {profile?.bio ? <p className="mt-1 max-w-2xl text-[13.5px]">{profile.bio}</p> : null}
        </div>
      </header>

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Sources collected" value={Number(m.resources_collected)} />
        <Stat label="Notes" value={Number(m.notes_created)} />
        <Stat label="Findings submitted" value={Number(m.findings_submitted)} hint={`${Number(m.findings_verified)} verified`} />
        <Stat label="Tasks completed" value={Number(m.tasks_completed)} hint={`${Number(m.pending_assignments)} open`} />
        <Stat label="Reviews given" value={Number(m.reviews_completed)} />
        <Stat label="Comments" value={Number(m.comments)} hint={`${Number(m.feedback_given)} as reviewer feedback`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          <Card>
            <CardBody>
              <h2 className="text-[17px] font-semibold">Recorded actions per week</h2>
              <p className="mb-2 text-[12.5px] text-muted">Last 12 weeks: sources added, notes, findings, completed tasks and reviews. Hover a week for the breakdown.</p>
              <ActivityChart rows={(weeks ?? []).map((w) => ({ week: w.week, resources: Number(w.resources), notes: Number(w.notes), findings: Number(w.findings), tasks_completed: Number(w.tasks_completed), reviews: Number(w.reviews) }))} />
            </CardBody>
          </Card>
          <Card>
            <CardBody>
              <h2 className="mb-3 text-[17px] font-semibold">Recent activity</h2>
              <ActivityFeed workspaceId={workspaceId} items={activity ?? []} people={people} empty="Nothing recorded yet." />
            </CardBody>
          </Card>
        </div>
        <aside className="space-y-4">
          <Card>
            <CardBody>
              <h2 className="mb-2 text-[16px] font-semibold">Open tasks</h2>
              {tasks?.length ? (
                <ul className="space-y-2 text-[13px]">
                  {tasks.map((t) => (
                    <li key={t.id}>
                      <Link href={`${base}/tasks/${t.id}`} className="hover:text-primary">{t.title}</Link>
                      <p className="text-[11.5px] text-muted">
                        {TASK_STATUS.find((s) => s.value === t.status)?.label}
                        {t.due_date ? <span className={t.due_date < today ? "text-danger" : undefined}> · due {formatDate(t.due_date)}</span> : null}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-[13px] text-muted">No open tasks assigned.</p>}
            </CardBody>
          </Card>
          <Card>
            <CardBody>
              <h2 className="mb-2 text-[16px] font-semibold">Findings</h2>
              {findings?.length ? (
                <ul className="space-y-2.5 text-[13px]">
                  {findings.map((f) => (
                    <li key={f.id} className="flex items-start justify-between gap-2">
                      <Link href={`${base}/findings/${f.id}`} className="line-clamp-2 hover:text-primary">{f.title}</Link>
                      <FindingStatusBadge status={f.status} />
                    </li>
                  ))}
                </ul>
              ) : <p className="text-[13px] text-muted">No findings yet.</p>}
            </CardBody>
          </Card>
          <Card>
            <CardBody>
              <h2 className="mb-2 text-[16px] font-semibold">Sources by type</h2>
              {types.length ? (
                <ul className="space-y-1.5 text-[13px]">
                  {types.map(([t, n]) => (
                    <li key={t} className="flex justify-between"><span>{RESOURCE_TYPES.find((r) => r.value === t)?.label ?? t}</span><span className="tabular-nums text-muted">{n}</span></li>
                  ))}
                </ul>
              ) : <p className="text-[13px] text-muted">No sources collected yet.</p>}
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
