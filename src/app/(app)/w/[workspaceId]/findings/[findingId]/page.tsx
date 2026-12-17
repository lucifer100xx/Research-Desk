import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, BookOpen, Lock, NotebookPen, ShieldCheck } from "lucide-react";
import { getWorkspaceContext, isUuid } from "@/server/session";
import { getMembers, getPeopleMap } from "@/server/queries";
import { canEdit, canManage, canParticipate, canReview } from "@/lib/permissions";
import { CONFIDENCE } from "@/lib/constants";
import { formatAuthors, type Author } from "@/lib/normalize";
import { cn, displayName, formatDate, timeAgo } from "@/lib/utils";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { FindingStatusBadge, ReviewStatusBadge } from "@/components/ui/status";
import { ReviewControls } from "@/components/review/review-controls";
import { ReviewHistory } from "@/components/review/review-history";
import { CommentThread } from "@/components/comments/comment-thread";
import { FindingActions } from "@/components/findings/finding-actions";
import { AddSourceButton, RemoveSourceButton } from "@/components/findings/add-source-dialog";

type Params = { workspaceId: string; findingId: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { workspaceId, findingId } = await params;
  if (!isUuid(findingId)) return { title: "Finding" };
  const { supabase } = await getWorkspaceContext(workspaceId);
  const { data } = await supabase.from("findings").select("title").eq("id", findingId).maybeSingle();
  return { title: data?.title ?? "Finding" };
}

export default async function FindingPage({ params }: { params: Promise<Params> }) {
  const { workspaceId, findingId } = await params;
  if (!isUuid(findingId)) notFound();
  const { supabase, user, role, workspace } = await getWorkspaceContext(workspaceId);
  const { data: f } = await supabase.from("findings").select("*").eq("id", findingId).eq("workspace_id", workspaceId).maybeSingle();
  if (!f) notFound();

  const [{ data: sources }, { data: fq }, { data: questions }, { data: reviews }, { data: comments }, members, people] = await Promise.all([
    supabase
      .from("finding_sources")
      .select("id, kind, page_ref, section, quote, note_id, created_by, created_at, resource:resources(id, title, authors, year, type, review_status, deleted_at)")
      .eq("finding_id", findingId)
      .order("created_at"),
    supabase.from("finding_questions").select("question_id").eq("finding_id", findingId),
    supabase.from("research_questions").select("id, question").eq("workspace_id", workspaceId).order("position"),
    supabase.from("reviews").select("id, actor_id, action, comment, checks, created_at, to_status").eq("target_type", "finding").eq("target_id", findingId).order("created_at", { ascending: false }),
    supabase.from("comments").select("id, author_id, body, parent_id, is_feedback, created_at, edited_at").eq("target_type", "finding").eq("target_id", findingId).is("deleted_at", null).order("created_at"),
    getMembers(workspaceId),
    getPeopleMap(workspaceId),
  ]);

  // Notes are fetched separately: RLS hides other people's private notes, and the
  // finding should say so rather than leak their titles.
  const noteIds = (sources ?? []).flatMap((s) => (s.note_id ? [s.note_id] : []));
  const { data: noteRows } = noteIds.length ? await supabase.from("notes").select("id, title, deleted_at").in("id", noteIds) : { data: [] };
  const noteMap = new Map((noteRows ?? []).map((n) => [n.id, n]));

  const archived = !!workspace.archived_at;
  const isContributor = f.contributor_id === user.id;
  const editable = canEdit(role) && !archived && (canManage(role) || isContributor);
  const reviewer = canReview(role) && !archived;
  const hasSources = (sources?.length ?? 0) > 0;
  const canRequest = editable && hasSources && ["draft", "changes_requested", "rejected"].includes(f.status);
  const canStart = reviewer && f.status === "submitted";
  const canDecide = reviewer && hasSources && ["submitted", "in_review"].includes(f.status);
  const selfBlocked = isContributor && !workspace.allow_self_review;
  const canDelete = !archived && (canManage(role) || (isContributor && f.status === "draft"));

  const base = `/w/${workspaceId}`;
  const contributor = f.contributor_id ? people.get(f.contributor_id) : undefined;
  const verifier = f.reviewer_id ? people.get(f.reviewer_id) : undefined;
  const linkedQs = (questions ?? []).map((q, i) => ({ ...q, n: i + 1 })).filter((q) => (fq ?? []).some((x) => x.question_id === q.id));
  const supporting = (sources ?? []).filter((s) => s.kind === "supporting");
  const contradicting = (sources ?? []).filter((s) => s.kind === "contradicting");
  const latestFeedback = (reviews ?? []).find((r) => ["changes_requested", "rejected"].includes(r.action) && r.comment);
  const commentRows = (comments ?? []).map((c) => ({ ...c, author_name: displayName(c.author_id ? people.get(c.author_id) : undefined) }));
  const mentionPeople = members.map((m) => ({ id: m.user_id, name: m.full_name || m.email || "Member" }));

  const [{ data: pickResources }, { data: pickNotes }] = editable
    ? await Promise.all([
        supabase.from("resources").select("id, title").eq("workspace_id", workspaceId).is("deleted_at", null).order("created_at", { ascending: false }).limit(500),
        supabase.from("notes").select("id, title").eq("workspace_id", workspaceId).is("deleted_at", null).order("updated_at", { ascending: false }).limit(300),
      ])
    : [{ data: [] }, { data: [] }];

  const sourceList = (list: typeof supporting, empty: string) =>
    list.length === 0 ? (
      <p className="text-[13px] text-muted">{empty}</p>
    ) : (
      <ul className="space-y-3">
        {list.map((s) => {
          const note = s.note_id ? noteMap.get(s.note_id) : undefined;
          const loc = [s.page_ref ? `p. ${s.page_ref}` : null, s.section].filter(Boolean).join(" · ");
          return (
            <li key={s.id} className="rounded-lg border border-line bg-bg/50 p-3.5">
              <div className="flex items-start gap-2.5">
                {s.resource ? <BookOpen className="mt-0.5 size-4 shrink-0 text-primary" /> : note ? <NotebookPen className="mt-0.5 size-4 shrink-0 text-primary" /> : <Lock className="mt-0.5 size-4 shrink-0 text-muted" />}
                <div className="min-w-0 flex-1">
                  {s.resource ? (
                    <>
                      <Link href={`${base}/library/${s.resource.id}${s.page_ref ? "?tab=document" : ""}`} className="font-medium text-heading hover:text-primary">{s.resource.title}</Link>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-muted">
                        <span>{[formatAuthors(Array.isArray(s.resource.authors) ? (s.resource.authors as Author[]) : [], 2), s.resource.year].filter(Boolean).join(", ") || "No author recorded"}</span>
                        <ReviewStatusBadge status={s.resource.review_status} />
                        {s.resource.deleted_at ? <span className="text-danger">In trash</span> : null}
                      </p>
                    </>
                  ) : note ? (
                    <Link href={`${base}/notes/${note.id}`} className="font-medium text-heading hover:text-primary">{note.title}{note.deleted_at ? <span className="ml-2 text-[12px] font-normal text-danger">In trash</span> : null}</Link>
                  ) : (
                    <span className="text-[13.5px] text-muted">A private note you don't have access to</span>
                  )}
                  {loc ? <p className="mt-1 text-[12.5px] text-ink/80">{loc}</p> : null}
                  {s.quote ? <blockquote className="mt-2 border-l-2 border-primary/50 pl-3 font-serif text-[14px] italic leading-relaxed text-ink/90">“{s.quote}”</blockquote> : null}
                </div>
                {editable ? <RemoveSourceButton workspaceId={workspaceId} findingId={findingId} sourceId={s.id} verified={f.status === "verified"} /> : null}
              </div>
            </li>
          );
        })}
      </ul>
    );

  return (
    <div className="mx-auto max-w-6xl">
      <nav aria-label="Breadcrumb" className="mb-3 text-[12.5px] text-muted">
        <Link href={`${base}/findings`} className="hover:text-ink">Research Findings</Link>
      </nav>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          <header>
            <div className="flex flex-wrap items-center gap-2">
              <FindingStatusBadge status={f.status} />
              <Badge tone={CONFIDENCE[f.confidence].tone}>{CONFIDENCE[f.confidence].label}</Badge>
              {f.category ? <span className="text-[12.5px] text-muted">{f.category}</span> : null}
            </div>
            <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <h1 className="text-[24px] font-semibold leading-tight sm:text-[28px]">{f.title}</h1>
              <FindingActions workspaceId={workspaceId} findingId={findingId} canEdit={editable} canDelete={canDelete} />
            </div>
            <p className="mt-2 flex items-center gap-2 text-[12.5px] text-muted">
              <Avatar id={f.contributor_id} name={displayName(contributor)} size={20} />
              {displayName(contributor)} · created {formatDate(f.created_at)} · updated {timeAgo(f.updated_at)}
            </p>
          </header>

          {latestFeedback && ["changes_requested", "rejected"].includes(f.status) ? (
            <div className="flex gap-3 rounded-xl border border-peach bg-peach/40 p-4 text-[13.5px]">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-primary" />
              <div>
                <p className="font-medium text-heading">{f.status === "rejected" ? "Rejected" : "Changes requested"} by {displayName(latestFeedback.actor_id ? people.get(latestFeedback.actor_id) : undefined)}</p>
                <p className="mt-1 whitespace-pre-wrap text-ink/90">{latestFeedback.comment}</p>
              </div>
            </div>
          ) : null}

          {f.body || f.contradictory_evidence ? (
            <Card>
              <CardBody className="space-y-4">
                {f.body ? <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{f.body}</p> : null}
                {f.contradictory_evidence ? (
                  <div className="rounded-lg bg-card-muted p-3.5">
                    <p className="text-[12px] font-medium uppercase tracking-wide text-muted">Caveats and contradicting evidence</p>
                    <p className="mt-1 whitespace-pre-wrap text-[14px]">{f.contradictory_evidence}</p>
                  </div>
                ) : null}
              </CardBody>
            </Card>
          ) : null}

          <section aria-labelledby="evidence-h">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 id="evidence-h" className="text-[19px] font-semibold">Evidence</h2>
              {editable ? <AddSourceButton workspaceId={workspaceId} findingId={findingId} resources={pickResources ?? []} notes={pickNotes ?? []} verified={f.status === "verified"} /> : null}
            </div>
            {!hasSources ? (
              <div className="rounded-xl border border-dashed border-danger/40 bg-danger-soft/40 p-4 text-[13.5px] text-ink">
                This finding has no sources yet. Add at least one before it can be reviewed.
              </div>
            ) : (
              <div className="space-y-5">
                <div>
                  <h3 className="mb-2 text-[13px] font-medium uppercase tracking-wide text-muted">Supporting · {supporting.length}</h3>
                  {sourceList(supporting, "No supporting sources.")}
                </div>
                {contradicting.length ? (
                  <div>
                    <h3 className="mb-2 text-[13px] font-medium uppercase tracking-wide text-muted">Contradicting · {contradicting.length}</h3>
                    {sourceList(contradicting, "")}
                  </div>
                ) : null}
              </div>
            )}
          </section>

          <section aria-labelledby="discussion-h">
            <h2 id="discussion-h" className="mb-3 text-[19px] font-semibold">Discussion</h2>
            <Card>
              <CardBody>
                <CommentThread
                  workspaceId={workspaceId}
                  targetType="finding"
                  targetId={findingId}
                  comments={commentRows}
                  currentUserId={user.id}
                  people={mentionPeople}
                  canComment={canParticipate(role) && !archived}
                  canGiveFeedback={canReview(role)}
                  canModerate={canManage(role)}
                  path={`${base}/findings/${findingId}`}
                />
              </CardBody>
            </Card>
          </section>
        </div>

        <aside className="space-y-4">
          <Card>
            <CardBody className="space-y-3">
              <h2 className="flex items-center gap-2 text-[16px] font-semibold"><ShieldCheck className="size-4 text-primary" /> Verification</h2>
              {f.status === "verified" ? (
                <p className="text-[13px]">Verified by {displayName(verifier)}{f.verified_at ? ` on ${formatDate(f.verified_at)}` : ""}. Editing the claim or its evidence sends it back for review.</p>
              ) : f.status === "draft" ? (
                <p className="text-[13px] text-muted">Draft. Only verified findings should be cited in reports.</p>
              ) : ["submitted", "in_review"].includes(f.status) ? (
                <p className="text-[13px] text-muted">Waiting for a reviewer. A reviewer has to confirm the sources say what the finding claims.</p>
              ) : (
                <p className="text-[13px] text-muted">Revise the finding, then send it for review again.</p>
              )}
              {!hasSources && editable && f.status !== "verified" ? <p className="text-[12.5px] text-danger">Add a source to enable review.</p> : null}
              <ReviewControls
                workspaceId={workspaceId}
                targetType="finding"
                targetId={findingId}
                canRequest={canRequest}
                canStart={canStart}
                canDecide={canDecide}
                selfBlocked={selfBlocked}
              />
              <ReviewHistory reviews={reviews ?? []} people={people} />
            </CardBody>
          </Card>

          <Card>
            <CardBody className="space-y-2">
              <h2 className="text-[16px] font-semibold">Research questions</h2>
              {linkedQs.length ? (
                <ul className="space-y-2">
                  {linkedQs.map((q) => (
                    <li key={q.id} className="text-[13px]">
                      <Link href={`${base}/findings?question=${q.id}`} className="hover:text-primary">
                        <span className="mr-1.5 rounded bg-lavender/60 px-1.5 py-0.5 text-[11px] font-medium text-heading">RQ{q.n}</span>
                        {q.question}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={cn("text-[13px] text-muted")}>Not linked to a research question.</p>
              )}
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
