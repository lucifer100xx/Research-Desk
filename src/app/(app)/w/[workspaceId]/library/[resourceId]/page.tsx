import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, BookOpen, FileQuestion, Lightbulb, NotebookPen, Plus, Quote, Trash2 } from "lucide-react";
import { getWorkspaceContext, isUuid } from "@/server/session";
import { getMembers, getPeopleMap } from "@/server/queries";
import { canEdit, canManage, canParticipate, canReview } from "@/lib/permissions";
import { CITATION_STYLES, formatBibliography, formatInText, missingFields } from "@/lib/citations";
import { formatAuthors, isSafeHttpUrl, type Author } from "@/lib/normalize";
import { RESOURCE_TYPES, SCREENING, CONFIDENCE } from "@/lib/constants";
import { displayName, formatDate, timeAgo } from "@/lib/utils";
import { Card, CardBody } from "@/components/ui/card";
import { Badge, Chip } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { FindingStatusBadge, ReviewStatusBadge } from "@/components/ui/status";
import { TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { UrlTabs } from "@/components/ui/url-tabs";
import { ResourceActions } from "@/components/resources/resource-actions";
import { FilePanel } from "@/components/resources/file-panel";
import { CopyButton } from "@/components/ui/copy-button";
import { ReviewControls } from "@/components/review/review-controls";
import { ReviewHistory } from "@/components/review/review-history";
import { CommentThread } from "@/components/comments/comment-thread";
import { ActivityFeed } from "@/components/workspace/activity-feed";

type Params = { workspaceId: string; resourceId: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { workspaceId, resourceId } = await params;
  if (!isUuid(resourceId)) return { title: "Resource" };
  const { supabase } = await getWorkspaceContext(workspaceId);
  const { data } = await supabase.from("resources").select("title").eq("id", resourceId).maybeSingle();
  return { title: data?.title ?? "Resource" };
}

const TABS = ["overview", "document", "notes", "findings", "citations", "discussion", "related", "activity"] as const;

export default async function ResourcePage({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<{ tab?: string }> }) {
  const { workspaceId, resourceId } = await params;
  const { tab } = await searchParams;
  if (!isUuid(resourceId)) notFound();
  const { supabase, user, role, workspace } = await getWorkspaceContext(workspaceId);

  const { data: r } = await supabase
    .from("resources")
    .select("*, folder:folders(id, name), question:research_questions(id, question)")
    .eq("id", resourceId)
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (!r) notFound();

  const [
    { data: tagRows },
    { data: files },
    { data: bookmark },
    { data: reviews },
    { data: comments },
    { data: sources },
    { data: notes },
    { data: lit },
    { data: activity },
    members,
    people,
  ] = await Promise.all([
    supabase.from("resource_tags").select("tag_id, tag:tags(id, name)").eq("resource_id", resourceId),
    supabase.from("resource_files").select("id, file_name, mime_type, size_bytes, created_at").eq("resource_id", resourceId).order("created_at"),
    supabase.from("resource_bookmarks").select("resource_id").eq("resource_id", resourceId).eq("user_id", user.id).maybeSingle(),
    supabase.from("reviews").select("id, actor_id, action, comment, checks, created_at, to_status").eq("target_type", "resource").eq("target_id", resourceId).order("created_at", { ascending: false }),
    supabase.from("comments").select("id, author_id, body, parent_id, is_feedback, created_at, edited_at").eq("target_type", "resource").eq("target_id", resourceId).is("deleted_at", null).order("created_at"),
    supabase.from("finding_sources").select("kind, page_ref, quote, finding:findings(id, title, status, confidence, updated_at)").eq("resource_id", resourceId),
    supabase.from("notes").select("id, title, author_id, visibility, updated_at, content_text").eq("resource_id", resourceId).is("deleted_at", null).order("updated_at", { ascending: false }),
    supabase.from("literature_reviews").select("id, screening_status, exclusion_reason, approved_at, main_findings").eq("resource_id", resourceId).maybeSingle(),
    supabase.from("activity_log").select("*").eq("workspace_id", workspaceId).eq("entity_id", resourceId).order("created_at", { ascending: false }).limit(30),
    getMembers(workspaceId),
    getPeopleMap(workspaceId),
  ]);

  const tagIds = (tagRows ?? []).map((t) => t.tag_id);
  const relatedQuery = supabase
    .from("resources")
    .select("id, title, type, year, authors, review_status")
    .eq("workspace_id", workspaceId)
    .is("deleted_at", null)
    .neq("id", resourceId)
    .limit(8);
  const relatedFilters: string[] = [];
  if (r.research_question_id) relatedFilters.push(`research_question_id.eq.${r.research_question_id}`);
  if (tagIds.length) {
    const { data: viaTags } = await supabase.from("resource_tags").select("resource_id").in("tag_id", tagIds).neq("resource_id", resourceId).limit(50);
    const ids = [...new Set((viaTags ?? []).map((v) => v.resource_id))];
    if (ids.length) relatedFilters.push(`id.in.(${ids.join(",")})`);
  }
  const related = relatedFilters.length ? (await relatedQuery.or(relatedFilters.join(","))).data ?? [] : [];

  const archivedWs = !!workspace.archived_at;
  const isContributor = r.contributor_id === user.id;
  const editable = canEdit(role) && !archivedWs;
  const canEditThis = editable && (canManage(role) || isContributor);
  const reviewer = canReview(role) && !archivedWs && !r.deleted_at;
  const status = r.review_status;
  const canRequest = canEditThis && !r.deleted_at && ["collected", "changes_requested", "rejected"].includes(status);
  const canStart = reviewer && status === "pending_review";
  const canDecide = reviewer && ["pending_review", "under_review"].includes(status);
  const selfBlocked = isContributor && !workspace.allow_self_review;

  const contributor = r.contributor_id ? people.get(r.contributor_id) : undefined;
  const typeLabel = RESOURCE_TYPES.find((t) => t.value === r.type)?.label ?? r.type;
  const authors = Array.isArray(r.authors) ? (r.authors as Author[]) : [];
  const missing = missingFields(r);
  const citations = CITATION_STYLES.map((s) => ({ ...s, text: formatBibliography([r], s.value)[0], inText: formatInText(r, s.value) }));
  const safeUrl = isSafeHttpUrl(r.url) ? r.url : null;
  const doiUrl = r.doi_normalized ? `https://doi.org/${r.doi_normalized}` : null;
  const findings = (sources ?? []).flatMap((s) => (s.finding ? [{ ...s.finding, kind: s.kind, page_ref: s.page_ref, quote: s.quote }] : []));
  const commentRows = (comments ?? []).map((c) => ({ ...c, author_name: displayName(c.author_id ? people.get(c.author_id) : undefined) }));
  const mentionPeople = members.map((m) => ({ id: m.user_id, name: m.full_name || m.email || "Member" }));
  const base = `/w/${workspaceId}`;
  const path = `${base}/library/${resourceId}`;
  const initialTab = (TABS as readonly string[]).includes(tab ?? "") ? tab! : (files?.length ? "document" : "overview");

  return (
    <div className="mx-auto max-w-6xl">
      <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-1.5 text-[12.5px] text-muted">
        <Link href={`${base}/library`} className="hover:text-ink">Research Library</Link>
        {r.folder ? (
          <>
            <span aria-hidden="true">/</span>
            <Link href={`${base}/library?folder=${r.folder.id}`} className="hover:text-ink">{r.folder.name}</Link>
          </>
        ) : null}
      </nav>

      {r.deleted_at ? (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-danger/30 bg-danger-soft px-4 py-2.5 text-[13.5px] text-danger">
          <Trash2 className="size-4" /> This resource is in the trash. Restore it to edit or review it.
        </div>
      ) : r.archived_at ? (
        <div className="mb-4 rounded-lg border border-line bg-card-muted px-4 py-2.5 text-[13.5px] text-muted">This resource is archived. It is hidden from the main library but still searchable.</div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Chip>{typeLabel}</Chip>
            <ReviewStatusBadge status={status} />
            {r.is_pinned ? <Badge tone="primary">Pinned</Badge> : null}
          </div>
          <h1 className="text-[26px] font-semibold leading-tight sm:text-[30px]">{r.title}</h1>
          <p className="mt-2 text-[14px] text-ink/85">
            {authors.length ? formatAuthors(authors, 8) : <span className="text-muted">No authors recorded</span>}
            {r.year ? <span className="text-muted"> · {r.year}</span> : null}
            {r.journal ? <span className="italic text-muted"> · {r.journal}</span> : null}
          </p>
          <div className="mt-4">
            <ResourceActions
              workspaceId={workspaceId}
              resourceId={resourceId}
              url={safeUrl ?? doiUrl}
              bookmarked={!!bookmark}
              pinned={r.is_pinned}
              archived={!!r.archived_at}
              deleted={!!r.deleted_at}
              canEditThis={canEditThis}
              canEditWorkspace={editable}
              canManageWorkspace={canManage(role) && !archivedWs}
            />
          </div>

          <UrlTabs defaultValue={initialTab} className="mt-6">
            <TabsList className="scrollbar-thin overflow-x-auto">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="document">Document{files?.length ? ` (${files.length})` : ""}</TabsTrigger>
              <TabsTrigger value="notes">Notes{notes?.length ? ` (${notes.length})` : ""}</TabsTrigger>
              <TabsTrigger value="findings">Findings{findings.length ? ` (${findings.length})` : ""}</TabsTrigger>
              <TabsTrigger value="citations">Citations</TabsTrigger>
              <TabsTrigger value="discussion">Discussion{commentRows.length ? ` (${commentRows.length})` : ""}</TabsTrigger>
              <TabsTrigger value="related">Related</TabsTrigger>
              <TabsTrigger value="activity">Activity</TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="space-y-6 pt-5">
              {r.relevance ? (
                <section className="rounded-xl border border-primary/20 bg-primary-soft/50 p-4">
                  <p className="eyebrow mb-1">Why it matters</p>
                  <p className="whitespace-pre-wrap text-[14.5px] leading-relaxed text-ink">{r.relevance}</p>
                  {r.question ? <p className="mt-2 text-[12.5px] text-muted">Supports: {r.question.question}</p> : null}
                </section>
              ) : null}
              <TextBlock title="Summary" text={r.summary} />
              {r.key_findings.length ? (
                <section>
                  <h2 className="mb-2 text-[17px] font-semibold">Key findings</h2>
                  <ul className="space-y-1.5">
                    {r.key_findings.map((k, i) => (
                      <li key={i} className="flex gap-2.5 text-[14px] leading-relaxed text-ink">
                        <span className="mt-2 size-1.5 shrink-0 rounded-full bg-sage" />
                        {k}
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
              <TextBlock title="Abstract" text={r.abstract} />
              <TextBlock title="Description" text={r.description} />
              <div className="grid gap-6 sm:grid-cols-2">
                <TextBlock title="Methodology" text={r.methodology} />
                <TextBlock title="Limitations" text={r.limitations} />
                <TextBlock title="Why it was collected" text={r.collection_reason} />
                <TextBlock title="Page references" text={r.page_references} />
              </div>
              {!r.summary && !r.abstract && !r.key_findings.length && !r.methodology ? (
                <p className="text-[13.5px] text-muted">No summary or findings recorded yet.{canEditThis ? " Edit the resource to add them." : ""}</p>
              ) : null}
            </TabsContent>

            <TabsContent value="document" className="pt-5">
              <FilePanel
                workspaceId={workspaceId}
                files={files ?? []}
                canDelete={canEditThis}
                annotate={{ userId: user.id, canAnnotate: canParticipate(role) && !archivedWs, canModerate: canManage(role) && !archivedWs }}
              />
            </TabsContent>

            <TabsContent value="notes" className="pt-5">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-[13.5px] text-muted">Notes linked to this resource. Private notes are only visible to their author.</p>
                {editable ? (
                  <Button size="sm" asChild>
                    <Link href={`${base}/notes/new?resource=${resourceId}`}><Plus className="size-3.5" /> New note</Link>
                  </Button>
                ) : null}
              </div>
              {notes?.length ? (
                <ul className="divide-y divide-line rounded-xl border border-line bg-card">
                  {notes.map((n) => (
                    <li key={n.id}>
                      <Link href={`${base}/notes/${n.id}`} className="flex items-start gap-3 px-4 py-3 hover:bg-card-muted/60">
                        <NotebookPen className="mt-0.5 size-4 shrink-0 text-muted" />
                        <div className="min-w-0">
                          <p className="font-medium text-heading">{n.title || "Untitled note"}</p>
                          <p className="line-clamp-2 text-[13px] text-muted">{n.content_text || "Empty note"}</p>
                          <p className="mt-0.5 text-[11.5px] text-muted">
                            {displayName(n.author_id ? people.get(n.author_id) : undefined)} · {timeAgo(n.updated_at)}
                            {n.visibility === "private" ? " · Private" : ""}
                          </p>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[13.5px] text-muted">No notes on this resource yet.</p>
              )}
            </TabsContent>

            <TabsContent value="findings" className="pt-5">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-[13.5px] text-muted">Findings that cite this resource as evidence.</p>
                {editable ? (
                  <Button size="sm" asChild>
                    <Link href={`${base}/findings/new?resource=${resourceId}`}><Plus className="size-3.5" /> New finding</Link>
                  </Button>
                ) : null}
              </div>
              {findings.length ? (
                <ul className="space-y-2.5">
                  {findings.map((f) => (
                    <li key={f.id}>
                      <Link href={`${base}/findings/${f.id}`} className="block rounded-xl border border-line bg-card p-4 hover:border-line-strong">
                        <div className="flex flex-wrap items-center gap-2">
                          <Lightbulb className="size-4 text-primary" />
                          <p className="font-medium text-heading">{f.title}</p>
                          <FindingStatusBadge status={f.status} />
                          <Badge tone={CONFIDENCE[f.confidence].tone}>{CONFIDENCE[f.confidence].label}</Badge>
                          {f.kind === "contradicting" ? <Badge tone="danger">Contradicts</Badge> : null}
                        </div>
                        {f.quote ? <p className="mt-2 border-l-2 border-peach pl-3 text-[13.5px] italic text-ink/85">“{f.quote}”{f.page_ref ? <span className="not-italic text-muted"> (p. {f.page_ref})</span> : null}</p> : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[13.5px] text-muted">No findings cite this resource yet.</p>
              )}
            </TabsContent>

            <TabsContent value="citations" className="space-y-4 pt-5">
              {missing.length ? (
                <div className="flex gap-2.5 rounded-lg border border-peach bg-peach-soft px-4 py-3 text-[13.5px] text-peach-ink">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  <p>
                    Missing {missing.join(", ")}. Citations below leave those parts out rather than guessing.
                    {canEditThis ? <> <Link href={`${path}/edit`} className="font-medium underline">Fill them in</Link>.</> : null}
                  </p>
                </div>
              ) : null}
              {citations.map((c) => (
                <div key={c.value} className="rounded-xl border border-line bg-card p-4">
                  <div className="mb-1.5 flex items-center justify-between">
                    <p className="eyebrow">{c.label}</p>
                    <CopyButton text={c.text} label={`Copy ${c.label} citation`} />
                  </div>
                  <p className="font-serif text-[14.5px] leading-relaxed text-ink">{c.text}</p>
                  {c.inText ? <p className="mt-1.5 text-[12.5px] text-muted">In text: {c.inText}</p> : null}
                </div>
              ))}
              <p className="flex items-center gap-1.5 text-[12.5px] text-muted">
                <Quote className="size-3.5" /> Export BibTeX or RIS for many resources from the <Link href={`${base}/citations`} className="text-primary hover:underline">Citations</Link> page.
              </p>
            </TabsContent>

            <TabsContent value="discussion" className="pt-5">
              <CommentThread
                workspaceId={workspaceId}
                targetType="resource"
                targetId={resourceId}
                comments={commentRows}
                currentUserId={user.id}
                people={mentionPeople}
                canComment={canParticipate(role) && !archivedWs}
                canGiveFeedback={canReview(role)}
                canModerate={canManage(role)}
                path={path}
              />
            </TabsContent>

            <TabsContent value="related" className="pt-5">
              <p className="mb-3 text-[13.5px] text-muted">Resources that share tags or a research question with this one.</p>
              {related.length ? (
                <ul className="grid gap-2.5 sm:grid-cols-2">
                  {related.map((x) => (
                    <li key={x.id}>
                      <Link href={`${base}/library/${x.id}`} className="flex h-full gap-3 rounded-xl border border-line bg-card p-3.5 hover:border-line-strong">
                        <BookOpen className="mt-0.5 size-4 shrink-0 text-muted" />
                        <div className="min-w-0">
                          <p className="line-clamp-2 text-[14px] font-medium text-heading">{x.title}</p>
                          <p className="mt-0.5 text-[12px] text-muted">{[formatAuthors(x.authors, 2), x.year].filter(Boolean).join(" · ") || "No details"}</p>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[13.5px] text-muted">Nothing related yet. Add tags or link a research question to connect resources.</p>
              )}
            </TabsContent>

            <TabsContent value="activity" className="grid gap-6 pt-5 md:grid-cols-2">
              <section>
                <h2 className="mb-3 text-[16px] font-semibold">Review history</h2>
                <ReviewHistory reviews={reviews ?? []} people={people} />
              </section>
              <section>
                <h2 className="mb-3 text-[16px] font-semibold">Changes</h2>
                <ActivityFeed workspaceId={workspaceId} items={activity ?? []} people={people} />
              </section>
            </TabsContent>
          </UrlTabs>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <Card>
            <CardBody className="space-y-3">
              <p className="eyebrow">Verification</p>
              <div className="flex items-center gap-2">
                <ReviewStatusBadge status={status} />
                {status === "verified" && reviews?.find((x) => x.action === "approved") ? (
                  <span className="text-[12px] text-muted">
                    by {displayName(people.get(reviews.find((x) => x.action === "approved")!.actor_id ?? ""))}
                  </span>
                ) : null}
              </div>
              {status === "collected" ? <p className="text-[12.5px] text-muted">Not yet sent for review.</p> : null}
              {status === "changes_requested" && reviews?.[0]?.comment ? (
                <p className="rounded-lg bg-peach-soft px-3 py-2 text-[12.5px] text-peach-ink">{reviews[0].comment}</p>
              ) : null}
              <ReviewControls
                workspaceId={workspaceId}
                targetType="resource"
                targetId={resourceId}
                canRequest={canRequest}
                canStart={canStart}
                canDecide={canDecide}
                selfBlocked={selfBlocked}
              />
            </CardBody>
          </Card>

          <Card>
            <CardBody>
              <p className="eyebrow mb-3">Details</p>
              <dl className="space-y-2.5 text-[13px]">
                <Detail label="Collected by">
                  <span className="flex items-center gap-1.5">
                    <Avatar id={r.contributor_id} name={displayName(contributor)} size={20} />
                    {r.contributor_id ? (
                      <Link href={`${base}/team/${r.contributor_id}`} className="hover:text-primary">{displayName(contributor)}</Link>
                    ) : (
                      "Former member"
                    )}
                  </span>
                </Detail>
                <Detail label="Added">{formatDate(r.created_at)}</Detail>
                {r.updated_at !== r.created_at ? <Detail label="Last edited">{timeAgo(r.updated_at)}</Detail> : null}
                <Detail label="Type">{typeLabel}</Detail>
                {r.publisher ? <Detail label="Publisher">{r.publisher}</Detail> : null}
                {r.volume || r.issue ? <Detail label="Volume / issue">{[r.volume, r.issue].filter(Boolean).join(" / ")}</Detail> : null}
                {r.pages ? <Detail label="Pages">{r.pages}</Detail> : null}
                {r.doi ? (
                  <Detail label="DOI">
                    <a href={doiUrl ?? undefined} target="_blank" rel="noopener noreferrer" className="break-all text-primary hover:underline">{r.doi}</a>
                  </Detail>
                ) : null}
                {safeUrl ? (
                  <Detail label="Link">
                    <a href={safeUrl} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-primary hover:underline">{safeUrl.replace(/^https?:\/\//, "").slice(0, 60)}</a>
                  </Detail>
                ) : null}
                <Detail label="Metadata">{r.metadata_source === "manual" ? "Entered by hand" : `Imported from ${r.metadata_source === "crossref" ? "Crossref" : r.metadata_source === "openalex" ? "OpenAlex" : r.metadata_source}`}</Detail>
                {lit ? (
                  <Detail label="Literature review">
                    <Link href={`${base}/literature?entry=${lit.id}`} className="hover:text-primary">
                      <Badge tone={SCREENING[lit.screening_status].tone}>{SCREENING[lit.screening_status].label}</Badge>
                    </Link>
                  </Detail>
                ) : editable ? (
                  <Detail label="Literature review">
                    <Link href={`${base}/literature?add=${resourceId}`} className="text-primary hover:underline">Add to review</Link>
                  </Detail>
                ) : null}
              </dl>
              {tagRows?.length ? (
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {tagRows.map((t) =>
                    t.tag ? (
                      <Link key={t.tag.id} href={`${base}/library?tag=${t.tag.id}`}>
                        <Chip className="hover:border-primary/40">#{t.tag.name}</Chip>
                      </Link>
                    ) : null,
                  )}
                </div>
              ) : null}
            </CardBody>
          </Card>

          {r.question ? (
            <Card>
              <CardBody>
                <p className="eyebrow mb-1.5 flex items-center gap-1.5"><FileQuestion className="size-3.5" /> Research question</p>
                <p className="text-[13.5px] text-ink">{r.question.question}</p>
              </CardBody>
            </Card>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function TextBlock({ title, text }: { title: string; text: string | null }) {
  if (!text) return null;
  return (
    <section>
      <h2 className="mb-1.5 text-[17px] font-semibold">{title}</h2>
      <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-ink">{text}</p>
    </section>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[100px_1fr] gap-2">
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 text-ink">{children}</dd>
    </div>
  );
}
