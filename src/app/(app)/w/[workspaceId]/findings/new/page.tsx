import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getWorkspaceContext, isUuid } from "@/server/session";
import { canEdit } from "@/lib/permissions";
import { PageHeader } from "@/components/ui/misc";
import { FindingForm } from "@/components/findings/finding-form";

export const metadata: Metadata = { title: "New finding" };

export default async function NewFindingPage({ params, searchParams }: { params: Promise<{ workspaceId: string }>; searchParams: Promise<{ resource?: string; note?: string }> }) {
  const { workspaceId } = await params;
  const sp = await searchParams;
  const { supabase, role, workspace } = await getWorkspaceContext(workspaceId);
  if (!canEdit(role) || workspace.archived_at) redirect(`/w/${workspaceId}/findings`);
  const [{ data: questions }, { data: resources }, { data: notes }] = await Promise.all([
    supabase.from("research_questions").select("id, question").eq("workspace_id", workspaceId).order("position"),
    supabase.from("resources").select("id, title").eq("workspace_id", workspaceId).is("deleted_at", null).order("created_at", { ascending: false }).limit(500),
    supabase.from("notes").select("id, title").eq("workspace_id", workspaceId).is("deleted_at", null).order("updated_at", { ascending: false }).limit(300),
  ]);
  const defaultSource = isUuid(sp.resource) ? `r:${sp.resource}` : isUuid(sp.note) ? `n:${sp.note}` : undefined;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="New finding"
        description="State the claim, then point to exactly where the evidence is."
        breadcrumb={[{ label: "Research Findings", href: `/w/${workspaceId}/findings` }, { label: "New finding" }]}
      />
      <FindingForm workspaceId={workspaceId} questions={questions ?? []} resources={resources ?? []} notes={notes ?? []} defaultSource={defaultSource} />
    </div>
  );
}
