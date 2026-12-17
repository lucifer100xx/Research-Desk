import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { addDays, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameMonth, isToday, parseISO, startOfMonth, startOfWeek } from "date-fns";
import { ChevronLeft, ChevronRight, ClipboardList, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getWorkspaceContext, isUuid } from "@/server/session";
import { getMembers, getResearchQuestions } from "@/server/queries";
import { canEdit } from "@/lib/permissions";
import { TASK_STATUS, type TaskStatus } from "@/lib/constants";
import { cn, displayName, formatShortDate, isOverdue } from "@/lib/utils";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { AvatarStack } from "@/components/ui/avatar";
import { PriorityBadge } from "@/components/ui/status";
import { Badge } from "@/components/ui/badge";
import { TasksShell } from "@/components/tasks/tasks-shell";
import { TaskFilters } from "@/components/tasks/task-filters";
import type { TaskCard } from "@/components/tasks/types";

export const metadata: Metadata = { title: "Research Tasks" };

type SP = { scope?: string; view?: string; month?: string; task?: string; new?: string };

export default async function TasksPage({ params, searchParams }: { params: Promise<{ workspaceId: string }>; searchParams: Promise<SP> }) {
  const { workspaceId } = await params;
  const sp = await searchParams;
  // Notification links use ?task=, which predates the task page.
  if (isUuid(sp.task)) redirect(`/w/${workspaceId}/tasks/${sp.task}`);
  const { supabase, user, role, workspace } = await getWorkspaceContext(workspaceId);
  const editable = canEdit(role) && !workspace.archived_at;

  const [{ data: rows }, { data: subs }, { data: commentRows }, members, questions, { data: milestones }] = await Promise.all([
    supabase
      .from("tasks")
      .select("id, title, status, priority, due_date, start_date, position, requires_approval, parent_id, task_assignees(user_id), task_checklist_items(done), task_resources(resource_id)")
      .eq("workspace_id", workspaceId)
      .is("parent_id", null)
      .order("position"),
    supabase.from("tasks").select("parent_id").eq("workspace_id", workspaceId).not("parent_id", "is", null),
    supabase.from("comments").select("target_id").eq("workspace_id", workspaceId).eq("target_type", "task").is("deleted_at", null),
    getMembers(workspaceId),
    getResearchQuestions(workspaceId),
    supabase.from("milestones").select("id, title").eq("workspace_id", workspaceId).order("position"),
  ]);

  const names = new Map(members.map((m) => [m.user_id, displayName(m)]));
  const count = (list: { parent_id?: string | null; target_id?: string }[] | null, key: "parent_id" | "target_id") => {
    const map = new Map<string, number>();
    for (const r of list ?? []) {
      const k = r[key];
      if (k) map.set(k, (map.get(k) ?? 0) + 1);
    }
    return map;
  };
  const subCounts = count(subs, "parent_id");
  const commentCounts = count(commentRows, "target_id");

  const all: TaskCard[] = (rows ?? []).map((t) => ({
    id: t.id,
    title: t.title,
    status: t.status,
    priority: t.priority,
    due_date: t.due_date,
    start_date: t.start_date,
    position: t.position,
    requires_approval: t.requires_approval,
    parent_id: t.parent_id,
    assignees: t.task_assignees.map((a) => ({ id: a.user_id, name: names.get(a.user_id) ?? "Former member" })),
    checklist: { done: t.task_checklist_items.filter((c) => c.done).length, total: t.task_checklist_items.length },
    subtasks: subCounts.get(t.id) ?? 0,
    resources: t.task_resources.length,
    comments: commentCounts.get(t.id) ?? 0,
  }));

  const scope = sp.scope ?? "all";
  const mine = (t: TaskCard) => t.assignees.some((a) => a.id === user.id);
  const overdue = (t: TaskCard) => isOverdue(t.due_date, t.status);
  const review = (t: TaskCard) => t.status === "in_review";
  const tasks = all.filter((t) => (scope === "mine" ? mine(t) : scope === "overdue" ? overdue(t) : scope === "review" ? review(t) : true));
  const counts = { all: all.length, mine: all.filter(mine).length, overdue: all.filter(overdue).length, review: all.filter(review).length };
  const view = sp.view === "list" || sp.view === "calendar" ? sp.view : "board";
  const people = members.filter((m) => m.role !== "viewer").map((m) => ({ id: m.user_id, name: displayName(m) }));
  const base = `/w/${workspaceId}`;

  return (
    <div>
      <PageHeader
        title="Research Tasks"
        description="Plan the work, see who's on what, and get sign-off where it matters."
        actions={
          editable ? (
            <Button asChild className="hidden lg:inline-flex">
              <Link href={`?${new URLSearchParams({ ...(sp.view ? { view: sp.view } : {}), ...(sp.scope ? { scope: sp.scope } : {}), new: "1" })}`} scroll={false}>
                <Plus /> New task
              </Link>
            </Button>
          ) : null
        }
      />
      <TaskFilters counts={counts} />
      <TasksShell
        workspaceId={workspaceId}
        view={view}
        tasks={tasks}
        people={people}
        milestones={(milestones ?? []).map((m) => ({ id: m.id, label: m.title }))}
        questions={questions.map((q) => ({ id: q.id, label: q.question }))}
        canEdit={editable}
      >
        {all.length === 0 ? (
          <EmptyState icon={<ClipboardList />} title="No tasks yet" description="Break the research into tasks, assign them, and track them on the board." />
        ) : view === "list" ? (
          <ListView tasks={tasks} base={base} />
        ) : (
          <CalendarView tasks={tasks} base={base} month={sp.month} />
        )}
      </TasksShell>
    </div>
  );
}

function ListView({ tasks, base }: { tasks: TaskCard[]; base: string }) {
  if (!tasks.length) return <p className="py-10 text-center text-[13.5px] text-muted">No tasks match this view.</p>;
  return (
    <div className="space-y-6">
      {TASK_STATUS.map((s) => {
        const list = tasks.filter((t) => t.status === s.value).sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"));
        if (!list.length) return null;
        return (
          <section key={s.value}>
            <h2 className="mb-2 flex items-center gap-2 font-sans text-[13.5px] font-semibold text-heading">
              {s.label} <span className="text-[12px] font-normal text-muted">{list.length}</span>
            </h2>
            <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-card">
              {list.map((t) => (
                <li key={t.id}>
                  <Link href={`${base}/tasks/${t.id}`} className="flex flex-col gap-2 px-4 py-3 hover:bg-card-muted/50 sm:flex-row sm:items-center">
                    <span className="min-w-0 flex-1 font-medium text-heading">{t.title}</span>
                    <span className="flex flex-wrap items-center gap-3 text-[12.5px] text-muted">
                      <PriorityBadge priority={t.priority} />
                      {t.requires_approval ? <Badge tone="lavender">Approval</Badge> : null}
                      {t.checklist.total ? <span>{t.checklist.done}/{t.checklist.total} done</span> : null}
                      <span className={cn("w-24", isOverdue(t.due_date, t.status) && "font-medium text-danger")}>{t.due_date ? formatShortDate(t.due_date) : "No due date"}</span>
                      {t.assignees.length ? <AvatarStack people={t.assignees} size={22} max={3} /> : <span className="w-[22px]" />}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function CalendarView({ tasks, base, month }: { tasks: TaskCard[]; base: string; month?: string }) {
  const anchor = month && /^\d{4}-\d{2}$/.test(month) ? parseISO(`${month}-01`) : new Date();
  const days = eachDayOfInterval({ start: startOfWeek(startOfMonth(anchor), { weekStartsOn: 1 }), end: endOfWeek(endOfMonth(anchor), { weekStartsOn: 1 }) });
  const byDay = new Map<string, TaskCard[]>();
  for (const t of tasks) if (t.due_date) byDay.set(t.due_date, [...(byDay.get(t.due_date) ?? []), t]);
  const undated = tasks.filter((t) => !t.due_date && t.status !== "completed");
  const prev = format(addDays(startOfMonth(anchor), -1), "yyyy-MM");
  const next = format(addDays(endOfMonth(anchor), 1), "yyyy-MM");
  const statusTone: Record<TaskStatus, string> = {
    todo: "border-line bg-card",
    in_progress: "border-peach bg-peach-soft",
    in_review: "border-lavender bg-lavender-soft",
    completed: "border-sage/40 bg-sage-soft line-through opacity-70",
  };
  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <Link href={`?view=calendar&month=${prev}`} className="rounded-md p-1.5 text-muted hover:bg-card-muted" aria-label="Previous month"><ChevronLeft className="size-4" /></Link>
        <h2 className="min-w-40 text-center text-[17px] font-semibold">{format(anchor, "MMMM yyyy")}</h2>
        <Link href={`?view=calendar&month=${next}`} className="rounded-md p-1.5 text-muted hover:bg-card-muted" aria-label="Next month"><ChevronRight className="size-4" /></Link>
      </div>
      {/* Phones get an agenda; the grid needs room. */}
      <ol className="space-y-2 md:hidden">
        {days.filter((d) => isSameMonth(d, anchor) && byDay.has(format(d, "yyyy-MM-dd"))).map((d) => (
          <li key={d.toISOString()} className="rounded-xl border border-line bg-card p-3">
            <p className="mb-1.5 text-[12.5px] font-medium text-muted">{format(d, "EEE, MMM d")}</p>
            <ul className="space-y-1">
              {byDay.get(format(d, "yyyy-MM-dd"))!.map((t) => (
                <li key={t.id}><Link href={`${base}/tasks/${t.id}`} className={cn("block rounded-md border px-2 py-1 text-[13px]", statusTone[t.status])}>{t.title}</Link></li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      <div className="hidden overflow-hidden rounded-xl border border-line bg-line md:grid md:grid-cols-7 md:gap-px">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <div key={d} className="bg-card-muted px-2 py-1.5 text-[12px] font-medium text-muted">{d}</div>
        ))}
        {days.map((d) => {
          const key = format(d, "yyyy-MM-dd");
          const items = byDay.get(key) ?? [];
          return (
            <div key={key} className={cn("min-h-28 bg-card p-1.5", !isSameMonth(d, anchor) && "bg-card-muted/40")}>
              <p className={cn("mb-1 text-[12px]", isToday(d) ? "inline-grid size-5 place-items-center rounded-full bg-primary font-semibold text-white" : isSameMonth(d, anchor) ? "text-ink" : "text-muted/60")}>{format(d, "d")}</p>
              <ul className="space-y-1">
                {items.slice(0, 3).map((t) => (
                  <li key={t.id}>
                    <Link href={`${base}/tasks/${t.id}`} title={t.title} className={cn("block truncate rounded border px-1.5 py-0.5 text-[11.5px] text-ink", statusTone[t.status])}>{t.title}</Link>
                  </li>
                ))}
                {items.length > 3 ? <li className="px-1 text-[11px] text-muted">+{items.length - 3} more</li> : null}
              </ul>
            </div>
          );
        })}
      </div>
      {undated.length ? (
        <p className="mt-3 text-[12.5px] text-muted">{undated.length} open task{undated.length === 1 ? " has" : "s have"} no due date and {undated.length === 1 ? "isn't" : "aren't"} shown.</p>
      ) : null}
    </div>
  );
}
