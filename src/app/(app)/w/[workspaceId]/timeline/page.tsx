import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, CheckCircle2, Circle, CircleDot, Flag, MapPin, Users } from "lucide-react";
import { getWorkspaceContext, getDict } from "@/server/session";
import { canManage, canParticipate } from "@/lib/permissions";
import { cn, daysAgoIso, formatDate } from "@/lib/utils";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AddMilestoneButton, MilestoneMenu } from "@/components/timeline/milestone-controls";
import { AddEventButton, DeleteEventButton, LocalTime } from "@/components/timeline/event-controls";

export const metadata: Metadata = { title: "Timeline" };

export default async function TimelinePage({ params }: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await params;
  const t = await getDict();
  const { supabase, user, role, workspace } = await getWorkspaceContext(workspaceId);
  const now = daysAgoIso(0);
  const today = now.slice(0, 10);
  const in14 = daysAgoIso(-14).slice(0, 10);

  const [{ data: milestones }, { data: tasks }, { data: events }, { data: progress }] = await Promise.all([
    supabase.from("milestones").select("*").eq("workspace_id", workspaceId).order("position"),
    supabase.from("tasks").select("id, title, status, due_date, milestone_id, parent_id").eq("workspace_id", workspaceId).is("parent_id", null),
    supabase.from("events").select("*").eq("workspace_id", workspaceId).gte("starts_at", daysAgoIso(60)).order("starts_at"),
    supabase.rpc("workspace_progress", { p_workspace: workspaceId }),
  ]);
  const ms = milestones ?? [];
  const allTasks = tasks ?? [];
  const p = progress?.[0];
  const manager = canManage(role) && !workspace.archived_at;
  const participant = canParticipate(role) && !workspace.archived_at;
  const totalWeight = ms.reduce((s, m) => s + Number(m.weight), 0);
  const equalWeights = ms.every((m) => Number(m.weight) === Number(ms[0]?.weight));
  const doneTasks = allTasks.filter((t) => t.status === "completed").length;
  const upcomingEvents = (events ?? []).filter((e) => (e.ends_at ?? e.starts_at) >= now);
  const pastEvents = (events ?? []).filter((e) => (e.ends_at ?? e.starts_at) < now).reverse();
  const dueSoon = allTasks.filter((t) => t.status !== "completed" && t.due_date && t.due_date <= in14).sort((a, b) => a.due_date!.localeCompare(b.due_date!));
  const base = `/w/${workspaceId}`;

  const progressText =
    p?.method === "milestones"
      ? `Weighted by milestone. A milestone counts as done when marked complete; otherwise by the share of its tasks completed.`
      : p?.method === "tasks"
        ? `${doneTasks} of ${allTasks.length} tasks completed. Link tasks to milestones for a stage-by-stage view.`
        : "Nothing to measure yet. Progress appears once there are tasks or a completed milestone.";

  return (
    <div>
      <PageHeader
        title={t.pages.timeline.title}
        description={t.pages.timeline.description}
        actions={<>{manager ? <AddMilestoneButton workspaceId={workspaceId} /> : null}{participant ? <AddEventButton workspaceId={workspaceId} /> : null}</>}
      />

      <Card className="mb-6">
        <CardBody className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="shrink-0">
            <p className="text-[12.5px] text-muted">Overall progress</p>
            <p className="font-serif text-[34px] font-semibold leading-none text-heading">{p?.progress != null ? `${Number(p.progress)}%` : "—"}</p>
          </div>
          <div className="min-w-0 flex-1">
            {p?.progress != null ? (
              <div className="h-2.5 overflow-hidden rounded-full bg-card-muted" role="progressbar" aria-valuenow={Number(p.progress)} aria-valuemin={0} aria-valuemax={100} aria-label="Overall progress">
                <div className="h-full rounded-full bg-primary" style={{ width: `${Number(p.progress)}%` }} />
              </div>
            ) : null}
            <p className="mt-2 text-[12.5px] text-muted">{progressText}</p>
          </div>
        </CardBody>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-labelledby="stages-h" className="min-w-0">
          <h2 id="stages-h" className="mb-3 text-[19px] font-semibold">Stages</h2>
          {ms.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line-strong px-4 py-10 text-center text-[13.5px] text-muted">No milestones. {manager ? "Add the stages of your project." : ""}</p>
          ) : (
            <ol className="relative space-y-3 before:absolute before:bottom-4 before:left-[15px] before:top-4 before:w-px before:bg-line">
              {ms.map((m, i) => {
                const mt = allTasks.filter((t) => t.milestone_id === m.id);
                const md = mt.filter((t) => t.status === "completed").length;
                const overdue = !m.completed_at && m.due_date && m.due_date < today;
                const active = !m.completed_at && (md > 0 || (m.start_date && m.start_date <= today));
                const state = m.completed_at ? "done" : overdue ? "overdue" : active ? "active" : "upcoming";
                const Icon = state === "done" ? CheckCircle2 : state === "active" || state === "overdue" ? CircleDot : Circle;
                return (
                  <li key={m.id} className="relative flex gap-3">
                    <span className={cn("relative z-10 mt-3 flex size-8 shrink-0 items-center justify-center rounded-full border bg-card",
                      state === "done" ? "border-sage text-sage-ink" : state === "overdue" ? "border-danger/50 text-danger" : state === "active" ? "border-primary text-primary" : "border-line text-muted")}>
                      <Icon className="size-4" />
                    </span>
                    <Card className="min-w-0 flex-1 p-4">
                      <div className="flex items-start gap-2">
                        <div className="min-w-0 flex-1">
                          <h3 className="font-serif text-[16px] font-semibold text-heading">{m.title}</h3>
                          <p className="text-[12.5px] text-muted">
                            {m.start_date || m.due_date ? `${m.start_date ? formatDate(m.start_date) : "…"} – ${m.due_date ? formatDate(m.due_date) : "…"}` : "No dates set"}
                            {!equalWeights && totalWeight > 0 ? ` · ${Math.round((100 * Number(m.weight)) / totalWeight)}% of progress` : ""}
                          </p>
                        </div>
                        {state === "done" ? <Badge tone="sage">Complete</Badge> : state === "overdue" ? <Badge tone="danger">Past due</Badge> : state === "active" ? <Badge tone="peach">In progress</Badge> : null}
                        {manager ? <MilestoneMenu workspaceId={workspaceId} m={{ ...m, weight: Number(m.weight) }} first={i === 0} last={i === ms.length - 1} /> : null}
                      </div>
                      {m.description ? <p className="mt-1.5 text-[13.5px]">{m.description}</p> : null}
                      {mt.length ? (
                        <div className="mt-2.5">
                          <div className="flex justify-between text-[12px] text-muted"><span>{md} of {mt.length} tasks done</span><Link href={`${base}/tasks?view=list`} className="hover:text-ink">Tasks</Link></div>
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-card-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${(100 * md) / mt.length}%` }} /></div>
                        </div>
                      ) : null}
                    </Card>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <aside className="space-y-4">
          <Card>
            <CardBody>
              <h2 className="mb-3 text-[16px] font-semibold">Coming up</h2>
              {upcomingEvents.length === 0 && dueSoon.length === 0 ? <p className="text-[13px] text-muted">Nothing scheduled in the next two weeks.</p> : null}
              <ul className="space-y-3">
                {upcomingEvents.map((e) => (
                  <li key={e.id} className="flex gap-2.5 text-[13px]">
                    {e.kind === "deadline" ? <Flag className="mt-0.5 size-4 shrink-0 text-danger" /> : e.kind === "meeting" ? <Users className="mt-0.5 size-4 shrink-0 text-primary" /> : <CalendarClock className="mt-0.5 size-4 shrink-0 text-primary" />}
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-heading">{e.title}</p>
                      <p className="text-[12px] text-muted"><LocalTime iso={e.starts_at} />{e.ends_at ? <> – <LocalTime iso={e.ends_at} withDate={e.ends_at.slice(0, 10) !== e.starts_at.slice(0, 10)} /></> : null}</p>
                      {e.location ? <p className="flex items-center gap-1 truncate text-[12px] text-muted"><MapPin className="size-3" /> {e.location}</p> : null}
                      {e.notes ? <p className="mt-0.5 whitespace-pre-wrap text-[12.5px]">{e.notes}</p> : null}
                    </div>
                    {participant && (manager || e.created_by === user.id) ? <DeleteEventButton workspaceId={workspaceId} id={e.id} title={e.title} /> : null}
                  </li>
                ))}
                {dueSoon.map((t) => (
                  <li key={t.id} className="flex gap-2.5 text-[13px]">
                    <Flag className={cn("mt-0.5 size-4 shrink-0", t.due_date! < today ? "text-danger" : "text-muted")} />
                    <div className="min-w-0">
                      <Link href={`${base}/tasks/${t.id}`} className="font-medium text-heading hover:text-primary">{t.title}</Link>
                      <p className={cn("text-[12px]", t.due_date! < today ? "text-danger" : "text-muted")}>Task {t.due_date! < today ? "overdue since" : "due"} {formatDate(t.due_date!)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>
          {pastEvents.length ? (
            <Card>
              <CardBody>
                <h2 className="mb-2 text-[16px] font-semibold">Recent</h2>
                <ul className="space-y-2 text-[13px]">
                  {pastEvents.slice(0, 8).map((e) => (
                    <li key={e.id} className="text-muted"><span className="text-ink">{e.title}</span> · <LocalTime iso={e.starts_at} /></li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
