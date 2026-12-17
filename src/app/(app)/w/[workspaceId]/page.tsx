import Link from "next/link";
import {
  ArrowRight, BookOpen, CalendarClock, CheckCircle2, ClipboardList, FileUp, Lightbulb, NotebookPen, Pin, Plus, Users, Clock,
} from "lucide-react";
import { getProfile, getWorkspaceContext, listMyWorkspaces } from "@/server/session";
import { getPeopleMap, getProgress } from "@/server/queries";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { AvatarStack } from "@/components/ui/avatar";
import { ReviewStatusBadge } from "@/components/ui/status";
import { NotebookIllustration } from "@/components/illustrations";
import { WorkspaceIcon } from "@/components/shell/workspace-icon";
import { ActivityFeed } from "@/components/workspace/activity-feed";
import { RESOURCE_TYPE_LABEL, WORKSPACE_TYPE_LABEL } from "@/lib/constants";
import { canEdit } from "@/lib/permissions";
import { cn, displayName, formatShortDate, isOverdue, timeAgo } from "@/lib/utils";
import type { ActivityRow } from "@/lib/activity";

type Overview = {
  resources: number; resources_this_week: number; pending_tasks: number; overdue_tasks: number; verified_findings: number;
  findings: number; members: number; pending_reviews: number; notes: number; notes_this_week: number;
  tasks_completed_this_week: number; findings_this_week: number; verified_this_week: number;
};

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export default async function OverviewPage({ params }: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await params;
  const { supabase, workspace, role } = await getWorkspaceContext(workspaceId);
  const base = `/w/${workspaceId}`;
  const today = new Date().toISOString().slice(0, 10);

  const [profile, people, progress, workspaces, overviewRes, activityRes, uploadsRes, pinnedRes, notesRes, tasksRes, eventsRes, milestonesRes] = await Promise.all([
    getProfile(),
    getPeopleMap(workspaceId),
    getProgress(workspaceId),
    listMyWorkspaces(),
    supabase.rpc("workspace_overview", { p_workspace: workspaceId }),
    supabase.from("activity_log").select("*").eq("workspace_id", workspaceId).order("created_at", { ascending: false }).limit(10),
    supabase.from("resources").select("id, title, type, created_at, contributor_id, review_status").eq("workspace_id", workspaceId).is("deleted_at", null).order("created_at", { ascending: false }).limit(5),
    supabase.from("resources").select("id, title, type").eq("workspace_id", workspaceId).eq("is_pinned", true).is("deleted_at", null).order("updated_at", { ascending: false }).limit(5),
    supabase.from("notes").select("id, title, updated_at, visibility, content_text").eq("workspace_id", workspaceId).is("deleted_at", null).order("updated_at", { ascending: false }).limit(4),
    supabase.from("tasks").select("id, title, due_date, status, priority").eq("workspace_id", workspaceId).neq("status", "completed").not("due_date", "is", null).order("due_date").limit(6),
    supabase.from("events").select("id, title, starts_at, kind").eq("workspace_id", workspaceId).gte("starts_at", new Date().toISOString()).order("starts_at").limit(4),
    supabase.from("milestones").select("id, title, due_date").eq("workspace_id", workspaceId).is("completed_at", null).gte("due_date", today).order("due_date").limit(3),
  ]);

  const o = (overviewRes.data ?? {}) as Overview;
  const otherProjects = workspaces.filter((w) => !w.archived_at).slice(0, 6);
  const projectIds = otherProjects.map((w) => w.id);
  const sb = await createClient();
  const [membersRes, resCountRes, progressList] = await Promise.all([
    sb.from("workspace_members").select("workspace_id, user_id, profile:profiles!workspace_members_user_id_fkey(full_name)").in("workspace_id", projectIds),
    sb.from("resources").select("workspace_id").in("workspace_id", projectIds).is("deleted_at", null),
    Promise.all(projectIds.map((id) => getProgress(id))),
  ]);

  const upcoming = [
    ...(tasksRes.data ?? []).map((t) => ({ key: `t${t.id}`, title: t.title, date: t.due_date!, kind: "Task", href: `${base}/tasks?task=${t.id}`, overdue: isOverdue(t.due_date, t.status) })),
    ...(eventsRes.data ?? []).map((e) => ({ key: `e${e.id}`, title: e.title, date: e.starts_at, kind: e.kind === "meeting" ? "Meeting" : "Event", href: `${base}/timeline`, overdue: false })),
    ...(milestonesRes.data ?? []).map((m) => ({ key: `m${m.id}`, title: m.title, date: m.due_date!, kind: "Milestone", href: `${base}/timeline`, overdue: false })),
  ].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6);

  const firstName = (profile?.full_name ?? "").split(" ")[0];
  const editable = canEdit(role) && !workspace.archived_at;

  return (
    <div className="space-y-8">
      {/* Welcome */}
      <section className="relative overflow-hidden rounded-2xl border border-line bg-gradient-to-br from-peach-soft/80 via-card to-card px-6 py-7 sm:px-8">
        <div className="relative z-10 max-w-xl">
          <p className="eyebrow">Your research workspace</p>
          <h1 className="mt-2 text-[30px] font-semibold leading-tight sm:text-[36px]">
            {firstName ? `${greeting()}, ${firstName}.` : "Ideas grow together."}
          </h1>
          <p className="mt-2 text-[14.5px] text-muted">
            {workspace.name} · {WORKSPACE_TYPE_LABEL[workspace.type]}
            {workspace.deadline ? ` · due ${formatShortDate(workspace.deadline)}` : ""}
          </p>
          {editable ? (
            <div className="mt-5 flex flex-wrap gap-2">
              <Button asChild><Link href={`${base}/library/new`}><Plus /> Add resource</Link></Button>
              <Button asChild variant="secondary"><Link href={`${base}/notes/new`}><NotebookPen /> New note</Link></Button>
              <Button asChild variant="secondary"><Link href={`${base}/findings/new`}><Lightbulb /> Add finding</Link></Button>
              <Button asChild variant="ghost"><Link href={`${base}/tasks?new=1`}><ClipboardList /> New task</Link></Button>
            </div>
          ) : null}
        </div>
        <NotebookIllustration className="pointer-events-none absolute -right-6 bottom-[-18px] hidden w-[300px] opacity-95 md:block" />
      </section>

      {/* Stats */}
      <section aria-label="Workspace statistics" className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          { label: "Resources", value: o.resources ?? 0, hint: `${o.resources_this_week ?? 0} added this week`, icon: BookOpen, href: `${base}/library` },
          { label: "Pending tasks", value: o.pending_tasks ?? 0, hint: o.overdue_tasks ? `${o.overdue_tasks} overdue` : "None overdue", icon: ClipboardList, href: `${base}/tasks`, warn: !!o.overdue_tasks },
          { label: "Verified findings", value: o.verified_findings ?? 0, hint: `of ${o.findings ?? 0} findings`, icon: CheckCircle2, href: `${base}/findings` },
          { label: "Awaiting review", value: o.pending_reviews ?? 0, hint: "resources and findings", icon: Clock, href: `${base}/library?status=pending_review` },
          { label: "Team members", value: o.members ?? 0, hint: "in this workspace", icon: Users, href: `${base}/team` },
        ].map((s) => (
          <Link key={s.label} href={s.href} className="rounded-[var(--radius-card)] border border-line bg-card px-4 py-3.5 shadow-soft transition-colors hover:border-line-strong">
            <div className="flex items-center justify-between text-[12.5px] text-muted">
              <span>{s.label}</span>
              <s.icon className="size-4 text-primary" />
            </div>
            <div className="mt-1 font-serif text-[26px] font-semibold leading-none text-heading">{s.value}</div>
            <div className={cn("mt-1.5 text-[12px]", s.warn ? "text-danger" : "text-muted")}>{s.hint}</div>
          </Link>
        ))}
      </section>

      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          {/* Progress */}
          <Card>
            <CardHeader
              title="Research progress"
              description={
                progress.method === "milestones" ? "Weighted by milestone, from completed milestones and their tasks."
                  : progress.method === "tasks" ? "Share of top-level tasks completed."
                  : "Link tasks to milestones or complete milestones to track progress."
              }
              action={<Link href={`${base}/timeline`} className="text-[13px] text-primary hover:underline">Timeline</Link>}
            />
            <CardBody>
              {progress.progress == null ? (
                <p className="text-[13.5px] text-muted">No progress data yet.</p>
              ) : (
                <div className="flex items-center gap-4">
                  <Progress value={Number(progress.progress)} className="h-2" />
                  <span className="font-serif text-[22px] font-semibold text-heading">{Number(progress.progress)}%</span>
                </div>
              )}
            </CardBody>
          </Card>

          {/* Current research */}
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[20px] font-semibold">Current research</h2>
              <Link href="/workspaces" className="flex items-center gap-1 text-[13px] text-primary hover:underline">View all projects <ArrowRight className="size-3.5" /></Link>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {otherProjects.map((w, i) => {
                const mem = (membersRes.data ?? []).filter((m) => m.workspace_id === w.id);
                const count = (resCountRes.data ?? []).filter((r) => r.workspace_id === w.id).length;
                const p = progressList[i];
                return (
                  <Link key={w.id} href={`/w/${w.id}`} className={cn("group rounded-[var(--radius-card)] border bg-card p-4 shadow-soft transition-colors hover:border-line-strong", w.id === workspaceId ? "border-primary/50" : "border-line")}>
                    <div className="flex items-start justify-between">
                      <WorkspaceIcon icon={w.icon} color={w.color} size={42} />
                      {w.id === workspaceId ? <Badge tone="primary">Current</Badge> : null}
                    </div>
                    <h3 className="mt-3 truncate text-[16px] font-semibold">{w.name}</h3>
                    <p className="text-[12.5px] text-muted">{WORKSPACE_TYPE_LABEL[w.type]}</p>
                    <div className="mt-3 flex items-center gap-2">
                      <Progress value={p.progress == null ? 0 : Number(p.progress)} />
                      <span className="w-9 text-right text-[12px] font-semibold text-heading">{p.progress == null ? "—" : `${Number(p.progress)}%`}</span>
                    </div>
                    <div className="mt-3 flex items-center justify-between text-[12px] text-muted">
                      <AvatarStack people={mem.map((m) => ({ id: m.user_id, name: m.profile?.full_name ?? null }))} size={22} />
                      <span>{count} resources</span>
                    </div>
                    <p className="mt-2 text-[11.5px] text-muted">{w.deadline ? `Due ${formatShortDate(w.deadline)} · ` : ""}Updated {timeAgo(w.updated_at)}</p>
                  </Link>
                );
              })}
            </div>
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Recent uploads */}
            <Card>
              <CardHeader title="Recently added" action={<Link href={`${base}/library`} className="text-[13px] text-primary hover:underline">Library</Link>} />
              <CardBody className="pt-3">
                {uploadsRes.data?.length ? (
                  <ul className="divide-y divide-line">
                    {uploadsRes.data.map((r) => (
                      <li key={r.id} className="flex items-center gap-3 py-2.5">
                        <FileUp className="size-4 shrink-0 text-muted" />
                        <div className="min-w-0 flex-1">
                          <Link href={`${base}/library/${r.id}`} className="block truncate text-[13.5px] font-medium text-ink hover:text-primary">{r.title}</Link>
                          <p className="text-[12px] text-muted">{RESOURCE_TYPE_LABEL[r.type]} · {displayName(r.contributor_id ? people.get(r.contributor_id) : null)} · {timeAgo(r.created_at)}</p>
                        </div>
                        <ReviewStatusBadge status={r.review_status} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="py-6 text-center text-[13px] text-muted">Nothing collected yet.</p>
                )}
              </CardBody>
            </Card>

            {/* Notebook */}
            <Card>
              <CardHeader title="Research notebook" action={<Link href={`${base}/notes`} className="text-[13px] text-primary hover:underline">All notes</Link>} />
              <CardBody className="pt-3">
                {notesRes.data?.length ? (
                  <ul className="space-y-3">
                    {notesRes.data.map((n) => (
                      <li key={n.id}>
                        <Link href={`${base}/notes/${n.id}`} className="block rounded-lg border border-line bg-bg px-3 py-2.5 hover:border-line-strong">
                          <p className="flex items-center gap-2 truncate text-[13.5px] font-medium text-heading">
                            {n.title}
                            {n.visibility === "private" ? <Badge className="text-[10.5px]">Private</Badge> : null}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-[12.5px] text-muted">{n.content_text || "Empty note"}</p>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="py-6 text-center text-[13px] text-muted">No notes yet.</p>
                )}
              </CardBody>
            </Card>
          </div>
        </div>

        {/* Right column */}
        <div className="space-y-6">
          <Card>
            <CardHeader title="Upcoming deadlines" />
            <CardBody className="pt-3">
              {upcoming.length ? (
                <ul className="space-y-2.5">
                  {upcoming.map((u) => (
                    <li key={u.key}>
                      <Link href={u.href} className="flex items-center gap-3 rounded-lg px-1 py-1 hover:bg-card-muted">
                        <span className={cn("flex w-11 shrink-0 flex-col items-center rounded-md border py-1 text-center", u.overdue ? "border-danger/40 bg-danger-soft text-danger" : "border-line bg-bg text-heading")}>
                          <span className="text-[10px] uppercase">{formatShortDate(u.date).split(" ")[0]}</span>
                          <span className="font-serif text-[15px] font-semibold leading-none">{formatShortDate(u.date).split(" ")[1]}</span>
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[13.5px] text-ink">{u.title}</span>
                          <span className={cn("text-[11.5px]", u.overdue ? "text-danger" : "text-muted")}>{u.overdue ? "Overdue" : u.kind}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="flex items-center gap-2 py-3 text-[13px] text-muted"><CalendarClock className="size-4" /> Nothing scheduled.</p>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="This week" description="From the activity record" />
            <CardBody>
              <dl className="grid grid-cols-2 gap-3 text-[13px]">
                {[
                  ["Resources added", o.resources_this_week],
                  ["Notes written", o.notes_this_week],
                  ["Findings drafted", o.findings_this_week],
                  ["Items verified", o.verified_this_week],
                  ["Tasks completed", o.tasks_completed_this_week],
                ].map(([label, value]) => (
                  <div key={label as string} className="rounded-lg bg-bg px-3 py-2">
                    <dt className="text-[11.5px] text-muted">{label}</dt>
                    <dd className="font-serif text-[20px] font-semibold text-heading">{value ?? 0}</dd>
                  </div>
                ))}
              </dl>
            </CardBody>
          </Card>

          {pinnedRes.data?.length ? (
            <Card>
              <CardHeader title="Pinned resources" />
              <CardBody className="pt-3">
                <ul className="space-y-2">
                  {pinnedRes.data.map((r) => (
                    <li key={r.id}>
                      <Link href={`${base}/library/${r.id}`} className="flex items-center gap-2 text-[13.5px] text-ink hover:text-primary">
                        <Pin className="size-3.5 shrink-0 text-primary" /> <span className="truncate">{r.title}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          ) : null}

          <Card>
            <CardHeader title="Recent team activity" action={<Link href={`${base}/team`} className="text-[13px] text-primary hover:underline">Team</Link>} />
            <CardBody className="pt-3">
              <ActivityFeed workspaceId={workspaceId} items={(activityRes.data ?? []) as ActivityRow[]} people={people} />
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
