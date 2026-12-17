import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getWorkspaceContext, isUuid } from "@/server/session";
import { getFolders, getResearchQuestions } from "@/server/queries";
import { PageHeader } from "@/components/ui/misc";
import { ResourceForm } from "@/components/resources/resource-form";
import { canEdit, canManage } from "@/lib/permissions";

export const metadata: Metadata = { title: "Edit resource" };

export default async function EditResourcePage({ params }: { params: Promise<{ workspaceId: string; resourceId: string }> }) {
  const { workspaceId, resourceId } = await params;
  if (!isUuid(resourceId)) notFound();
  const { supabase, user, role } = await getWorkspaceContext(workspaceId);
  const [{ data: r }, folders, questions, { data: tagRows }] = await Promise.all([
    supabase.from("resources").select("*").eq("id", resourceId).eq("workspace_id", workspaceId).maybeSingle(),
    getFolders(workspaceId),
    getResearchQuestions(workspaceId),
    supabase.from("resource_tags").select("tag:tags(name)").eq("resource_id", resourceId),
  ]);
  if (!r) notFound();
  if (!canEdit(role) || (!canManage(role) && r.contributor_id !== user.id)) redirect(`/w/${workspaceId}/library/${resourceId}`);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Edit resource"
        description={r.review_status === "verified" ? "This resource is verified. Changing its bibliographic details or findings sends it back for review." : undefined}
        breadcrumb={[{ label: "Library", href: `/w/${workspaceId}/library` }, { label: r.title, href: `/w/${workspaceId}/library/${r.id}` }, { label: "Edit" }]}
      />
      <ResourceForm
        workspaceId={workspaceId}
        resourceId={resourceId}
        folders={folders}
        questions={questions}
        initial={{
          type: r.type, title: r.title, description: r.description ?? "", authors: r.authors, year: r.year, journal: r.journal ?? "",
          publisher: r.publisher ?? "", volume: r.volume ?? "", issue: r.issue ?? "", pages: r.pages ?? "", doi: r.doi ?? "", url: r.url ?? "",
          abstract: r.abstract ?? "", summary: r.summary ?? "", key_findings: r.key_findings, relevance: r.relevance ?? "",
          collection_reason: r.collection_reason ?? "", methodology: r.methodology ?? "", limitations: r.limitations ?? "",
          page_references: r.page_references ?? "", folder_id: r.folder_id ?? "", research_question_id: r.research_question_id ?? "",
          tags: (tagRows ?? []).flatMap((t) => (t.tag ? [t.tag.name] : [])), metadata_source: r.metadata_source,
        }}
      />
    </div>
  );
}
