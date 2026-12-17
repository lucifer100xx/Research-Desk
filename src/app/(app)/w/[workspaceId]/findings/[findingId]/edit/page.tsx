import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getWorkspaceContext, isUuid } from "@/server/session";
import { canEdit, canManage } from "@/lib/permissions";
import { PageHeader } from "@/components/ui/misc";
import { FindingForm } from "@/components/findings/finding-form";

export const metadata: Metadata = { title: "Edit finding" };

export default async function EditFindingPage({ params }: { params: Promise<{ workspaceId: string; findingId: string }> }) {
  const { workspaceId, findingId } = await params;
  if (!isUuid(findingId)) notFound();
  const { supabase, user, role, workspace } = await getWorkspaceContext(workspaceId);
  const { data: f } = await supabase
    .from("findings")
    .select("id, title, body, category, confidence, contradictory_evidence, status, contributor_id, questions:finding_questions(question_id)")
    .eq("id", findingId)
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (!f) notFound();
  const detail = `/w/${workspaceId}/findings/${findingId}`;
  if (!canEdit(role) || workspace.archived_at || !(canManage(role) || f.contributor_id === user.id)) redirect(detail);
  const { data: questions } = await supabase.from("research_questions").select("id, question").eq("workspace_id", workspaceId).order("position");
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Edit finding"
        description={f.status === "verified" ? "This finding is verified. Saving changes sends it back for review." : undefined}
        breadcrumb={[{ label: "Research Findings", href: `/w/${workspaceId}/findings` }, { label: f.title, href: detail }, { label: "Edit" }]}
      />
      <FindingForm
        workspaceId={workspaceId}
        findingId={findingId}
        initial={{ title: f.title, body: f.body, category: f.category, confidence: f.confidence, contradictory_evidence: f.contradictory_evidence, question_ids: f.questions.map((q) => q.question_id) }}
        questions={questions ?? []}
        resources={[]}
        notes={[]}
      />
    </div>
  );
}
