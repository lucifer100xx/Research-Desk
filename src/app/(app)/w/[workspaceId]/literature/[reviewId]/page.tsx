import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, ExternalLink, ShieldCheck } from "lucide-react";
import { getWorkspaceContext, isUuid } from "@/server/session";
import { getMembers, getPeopleMap } from "@/server/queries";
import { canEdit, canManage, canParticipate, canReview } from "@/lib/permissions";
import { SCREENING } from "@/lib/constants";
import { formatAuthors, type Author } from "@/lib/normalize";
import { displayName, formatDate } from "@/lib/utils";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ReviewControls } from "@/components/review/review-controls";
import { ReviewHistory } from "@/components/review/review-history";
import { CommentThread } from "@/components/comments/comment-thread";
import { EntryForm } from "@/components/literature/entry-form";
import { ScreeningButtons } from "@/components/literature/screening-buttons";
import { RemoveEntryButton } from "@/components/literature/remove-entry-button";

type Params = { workspaceId: string; reviewId: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { workspaceId, reviewId } = await params;
  if (!isUuid(reviewId)) return { title: "Literature entry" };
  const { supabase } = await getWorkspaceContext(workspaceId);
  const { data } = await supabase.from("literature_reviews").select("resource:resources(title)").eq("id", reviewId).maybeSingle();
  return { title: data?.resource?.title ? `Review: ${data.resource.title}` : "Literature entry" };
}

export default async function LiteratureEntryPage({ params }: { params: Promise<Params> }) {
  const { workspaceId, reviewId } = await params;
  if (!isUuid(reviewId)) notFound();
  const { supabase, user, role, workspace } = await getWorkspaceContext(workspaceId);
  const { data: e } = await supabase
    .from("literature_reviews")
    .select("*, resource:resources(id, title, authors, year, journal, type, deleted_at)")
    .eq("id", reviewId)
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (!e || !e.resource) notFound();

  const [{ data: columns }, { data: reviews }, { data: comments }, members, people] = await Promise.all([
    supabase.from("literature_columns").select("id, label").eq("workspace_id", workspaceId).order("position"),
    supabase.from("reviews").select("id, actor_id, action, comment, checks, created_at, to_status").eq("target_type", "literature_review").eq("target_id", reviewId).order("created_at", { ascending: false }),
    supabase.from("comments").select("id, author_id, body, parent_id, is_feedback, created_at, edited_at").eq("target_type", "literature_review").eq("target_id", reviewId).is("deleted_at", null).order("created_at"),
    getMembers(workspaceId),
    getPeopleMap(workspaceId),
  ]);

  const base = `/w/${workspaceId}`;
  const archived = !!workspace.archived_at;
  const writable = canEdit(role) && !archived;
  const reviewer = canReview(role) && !archived;
  const approved = !!e.approved_at;
  const isReviewer = e.reviewer_id === user.id;
  const r = e.resource;
  const authors = formatAuthors(Array.isArray(r.authors) ? (r.authors as Author[]) : [], 3);
  const commentRows = (comments ?? []).map((c) => ({ ...c, author_name: displayName(c.author_id ? people.get(c.author_id) : undefined) }));

  return (
    <div className="mx-auto max-w-6xl">
      <nav aria-label="Breadcrumb" className="mb-3 text-[12.5px] text-muted">
        <Link href={`${base}/literature`} className="hover:text-ink">Literature Review</Link>
      </nav>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          <header>
            <div className="flex flex-wrap gap-2">
              <Badge tone={SCREENING[e.screening_status].tone}>{SCREENING[e.screening_status].label}</Badge>
              {approved ? <Badge tone="sage"><CheckCircle2 className="size-3" /> Approved</Badge> : null}
            </div>
            <h1 className="mt-2 text-[24px] font-semibold leading-tight sm:text-[28px]">{r.title}</h1>
            <p className="mt-1 text-[13.5px] text-muted">{[authors, r.year, r.journal].filter(Boolean).join(" · ") || "No author recorded"}</p>
            <Link href={`${base}/library/${r.id}`} className="mt-2 inline-flex items-center gap-1.5 text-[13px] text-primary hover:underline">
              <ExternalLink className="size-3.5" /> Open in the library
            </Link>
            {e.exclusion_reason ? <p className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-[13px] text-danger">Excluded: {e.exclusion_reason}</p> : null}
          </header>

          <Card>
            <CardBody>
              <h2 className="mb-4 text-[18px] font-semibold">Extraction</h2>
              <EntryForm
                workspaceId={workspaceId}
                entryId={e.id}
                initial={e}
                custom={e.custom}
                columns={columns ?? []}
                readOnly={!writable}
                approved={approved}
              />
            </CardBody>
          </Card>

          <section aria-labelledby="lit-discussion">
            <h2 id="lit-discussion" className="mb-3 text-[19px] font-semibold">Discussion</h2>
            <Card>
              <CardBody>
                <CommentThread
                  workspaceId={workspaceId}
                  targetType="literature_review"
                  targetId={e.id}
                  comments={commentRows}
                  currentUserId={user.id}
                  people={members.map((m) => ({ id: m.user_id, name: m.full_name || m.email || "Member" }))}
                  canComment={canParticipate(role) && !archived}
                  canGiveFeedback={canReview(role)}
                  canModerate={canManage(role)}
                  path={`${base}/literature/${e.id}`}
                />
              </CardBody>
            </Card>
          </section>
        </div>

        <aside className="space-y-4">
          <Card>
            <CardBody className="space-y-3">
              <h2 className="text-[16px] font-semibold">Screening</h2>
              <p className="text-[13px] text-muted">Decide whether this source belongs in the review. Excluding needs a reason.</p>
              {writable ? <ScreeningButtons workspaceId={workspaceId} entryId={e.id} status={e.screening_status} title={r.title} /> : null}
            </CardBody>
          </Card>
          <Card>
            <CardBody className="space-y-3">
              <h2 className="flex items-center gap-2 text-[16px] font-semibold"><ShieldCheck className="size-4 text-primary" /> Approval</h2>
              <p className="text-[13px] text-muted">
                {approved
                  ? `Approved by ${displayName(e.approved_by ? people.get(e.approved_by) : undefined)} on ${formatDate(e.approved_at!)}. Editing the extraction removes the approval.`
                  : "A reviewer checks the extraction against the source before it is approved."}
              </p>
              <ReviewControls
                workspaceId={workspaceId}
                targetType="literature_review"
                targetId={e.id}
                canRequest={writable && !approved}
                canStart={false}
                canDecide={reviewer && !approved}
                selfBlocked={isReviewer && !workspace.allow_self_review}
                requestLabel="Ask for approval"
              />
              <ReviewHistory reviews={reviews ?? []} people={people} />
            </CardBody>
          </Card>
          <Card>
            <CardBody className="space-y-1.5 text-[13px]">
              <p><span className="text-muted">Added by</span> {displayName(e.reviewer_id ? people.get(e.reviewer_id) : undefined)}</p>
              <p><span className="text-muted">Added</span> {formatDate(e.created_at)}</p>
              <p><span className="text-muted">Last changed</span> {formatDate(e.updated_at)}</p>
              {writable && (canManage(role) || isReviewer) ? <div className="pt-2"><RemoveEntryButton workspaceId={workspaceId} entryId={e.id} /></div> : null}
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
