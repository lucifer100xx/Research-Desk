import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CornerLeftUp, ShieldCheck } from "lucide-react";
import { getWorkspaceContext, isUuid } from "@/server/session";
import { getMembers, getPeopleMap, getResearchQuestions } from "@/server/queries";
import { canEdit, canManage, canParticipate, canReview } from "@/lib/permissions";
import { TASK_STATUS_LABEL } from "@/lib/constants";
import { displayName, formatDate, isOverdue } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { PriorityBadge } from "@/components/ui/status";
import { CompletionEvidence, TaskMain, TaskSide, type TaskDetailData } from "@/components/tasks/task-detail";
import { ReviewControls } from "@/components/review/review-controls";
import { ReviewHistory } from "@/components/review/review-history";
import { CommentThread } from "@/components/comments/comment-thread";

type Params = { workspaceId: string; taskId: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { workspaceId, taskId } = await params;
  if (!isUuid(taskId)) return { title: "Task" };
  const { supabase } = await getWorkspaceContext(workspaceId);
  const { data } = await supabase.from("tasks").select("title").eq("id", taskId).maybeSingle();
  return { title: data?.title ?? "Task" };
}

export default async function TaskPage({ params }: { params: Promise<Params> }) {
  const { workspaceId, taskId } = await params;
  if (!isUuid(taskId)) notFound();
  const { supabase, user, role, workspace } = await getWorkspaceContext(workspaceId);

  const { data: t } = await supabase
    .from("tasks")
    .select("*, parent:parent_id(id, title), task_assignees(user_id), task_checklist_items(id, label, done, position), task_resources(resource:resources(id, title, deleted_at)), task_dependencies!task_dependencies_task_id_fkey(depends:depends_on_id(id, title, status))")
    .eq("id", taskId)
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (!t) notFound();

  const [{ data: subtasks }, { data: library }, { data: others }, { data: comments }, { data: reviews }, { data: milestones }, members, questions, people] = await Promise.all([
    supabase.from("tasks").select("id, title, status, due_date").eq("parent_id", taskId).order("position"),
    supabase.from("resources").select("id, title").eq("workspace_id", workspaceId).is("deleted_at", null).order("created_at", { ascending: false }).limit(300),
    supabase.from("tasks").select("id, title").eq("workspace_id", workspaceId).neq("id", taskId).neq("status", "completed").order("created_at", { ascending: false }).limit(200),
    supabase.from("comments").select("id, author_id, body, parent_id, is_feedback, created_at, edited_at").eq("target_type", "task").eq("target_id", taskId).is("deleted_at", null).order("created_at"),
    supabase.from("reviews").select("id, actor_id, action, comment, checks, created_at, to_status").eq("target_type", "task").eq("target_id", taskId).order("created_at", { ascending: false }),
    supabase.from("milestones").select("id, title").eq("workspace_id", workspaceId).order("position"),
    getMembers(workspaceId),
    getResearchQuestions(workspaceId),
    getPeopleMap(workspaceId),
  ]);

  const archived = !!workspace.archived_at;
  const assigneeIds = t.task_assignees.map((a) => a.user_id);
  const isAssignee = assigneeIds.includes(user.id);
  const editable = canEdit(role) && !archived && (canManage(role) || t.created_by === user.id || isAssignee);
  const reviewer = canReview(role) && !archived;

  const data: TaskDetailData = {
    id: t.id,
    title: t.title,
    description: t.description,
    status: t.status,
    priority: t.priority,
    start_date: t.start_date,
    due_date: t.due_date,
    milestone_id: t.milestone_id,
    research_question_id: t.research_question_id,
    requires_approval: t.requires_approval,
    completion_evidence: t.completion_evidence,
    assignees: assigneeIds,
    checklist: [...t.task_checklist_items].sort((a, b) => a.position - b.position).map(({ id, label, done }) => ({ id, label, done })),
    subtasks: subtasks ?? [],
    resources: t.task_resources.flatMap((r) => (r.resource && !r.resource.deleted_at ? [{ id: r.resource.id, title: r.resource.title }] : [])),
    dependsOn: t.task_dependencies.flatMap((d) => (d.depends ? [d.depends] : [])),
  };
  const personOptions = members.filter((m) => m.role !== "viewer").map((m) => ({ id: m.user_id, name: displayName(m) }));
  const msOptions = (milestones ?? []).map((m) => ({ id: m.id, label: m.title }));
  const rqOptions = questions.map((q) => ({ id: q.id, label: q.question }));
  const base = `/w/${workspaceId}`;
  const creator = t.created_by ? people.get(t.created_by) : undefined;
  const commentRows = (comments ?? []).map((c) => ({ ...c, author_name: displayName(c.author_id ? people.get(c.author_id) : undefined) }));
  const blocked = data.dependsOn.some((d) => d.status !== "completed");

  return (
    <div className="mx-auto max-w-6xl">
      <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-1.5 text-[12.5px] text-muted">
        <Link href={`${base}/tasks`} className="hover:text-ink">Research Tasks</Link>
        {t.parent ? (
          <>
            <span aria-hidden="true">/</span>
            <Link href={`${base}/tasks/${t.parent.id}`} className="inline-flex items-center gap-1 hover:text-ink"><CornerLeftUp className="size-3" /> {t.parent.title}</Link>
          </>
        ) : null}
      </nav>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Badge tone={t.status === "completed" ? "sage" : t.status === "in_review" ? "lavender" : t.status === "in_progress" ? "peach" : "neutral"}>{TASK_STATUS_LABEL[t.status]}</Badge>
        <PriorityBadge priority={t.priority} />
        {t.requires_approval ? <Badge tone="lavender"><ShieldCheck className="size-3" /> Needs approval</Badge> : null}
        {isOverdue(t.due_date, t.status) ? <Badge tone="danger">Overdue</Badge> : null}
        {blocked ? <Badge tone="peach">Blocked</Badge> : null}
        {t.approved_at ? <span className="text-[12.5px] text-sage-ink">Approved by {displayName(people.get(t.approved_by ?? ""))} on {formatDate(t.approved_at)}</span> : null}
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-8">
          <TaskMain
            workspaceId={workspaceId}
            task={data}
            canEdit={editable}
            people={personOptions}
            milestones={msOptions}
            questions={rqOptions}
            library={(library ?? []).map((r) => ({ id: r.id, label: r.title }))}
            otherTasks={(others ?? []).map((o) => ({ id: o.id, label: o.title }))}
          />
          <CompletionEvidence workspaceId={workspaceId} taskId={taskId} value={t.completion_evidence} canEdit={editable} />
          {t.requires_approval || reviews?.length ? (
            <section>
              <h2 className="mb-3 text-[17px] font-semibold">Approval</h2>
              <div className="mb-4">
                <ReviewControls
                  workspaceId={workspaceId}
                  targetType="task"
                  targetId={taskId}
                  canRequest={editable && t.requires_approval && (t.status === "todo" || t.status === "in_progress")}
                  requestLabel="Send for approval"
                  canStart={false}
                  canDecide={reviewer && t.status === "in_review"}
                  selfBlocked={t.created_by === user.id && !workspace.allow_self_review && t.requires_approval}
                />
              </div>
              <ReviewHistory reviews={reviews ?? []} people={people} />
            </section>
          ) : null}
          <section>
            <h2 className="mb-3 text-[17px] font-semibold">Discussion</h2>
            <CommentThread
              workspaceId={workspaceId}
              targetType="task"
              targetId={taskId}
              comments={commentRows}
              currentUserId={user.id}
              people={members.map((m) => ({ id: m.user_id, name: displayName(m) }))}
              canComment={canParticipate(role) && !archived}
              canGiveFeedback={canReview(role)}
              canModerate={canManage(role)}
              path={`${base}/tasks/${taskId}`}
            />
          </section>
        </div>
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <TaskSide
            workspaceId={workspaceId}
            task={data}
            canEdit={editable}
            canDelete={!archived && (canManage(role) || t.created_by === user.id)}
            isReviewer={reviewer}
            people={personOptions}
            milestones={msOptions}
            questions={rqOptions}
          />
          <p className="mt-3 px-1 text-[12px] text-muted">
            Created by {displayName(creator)} on {formatDate(t.created_at)}
            {t.completed_at ? ` · completed ${formatDate(t.completed_at)}` : ""}
          </p>
        </aside>
      </div>
    </div>
  );
}
