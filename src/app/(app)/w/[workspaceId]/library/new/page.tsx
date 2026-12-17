import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getWorkspaceContext } from "@/server/session";
import { getFolders, getResearchQuestions } from "@/server/queries";
import { PageHeader } from "@/components/ui/misc";
import { ResourceForm } from "@/components/resources/resource-form";
import { canEdit } from "@/lib/permissions";

export const metadata: Metadata = { title: "Add resource" };

export default async function NewResourcePage({ params, searchParams }: { params: Promise<{ workspaceId: string }>; searchParams: Promise<{ mode?: string; folder?: string; type?: string }> }) {
  const { workspaceId } = await params;
  const sp = await searchParams;
  const { role, workspace } = await getWorkspaceContext(workspaceId);
  if (!canEdit(role) || workspace.archived_at) redirect(`/w/${workspaceId}/library`);
  const [folders, questions] = await Promise.all([getFolders(workspaceId), getResearchQuestions(workspaceId)]);
  const mode = sp.mode === "url" || sp.mode === "file" || sp.mode === "manual" ? sp.mode : "doi";
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Add a resource"
        description="You'll be recorded as the person who collected it."
        breadcrumb={[{ label: "Library", href: `/w/${workspaceId}/library` }, { label: "Add resource" }]}
      />
      <ResourceForm workspaceId={workspaceId} folders={folders} questions={questions} defaultMode={mode} initial={sp.folder || sp.type === "dataset" ? { ...(sp.folder ? { folder_id: sp.folder } : {}), ...(sp.type === "dataset" ? { type: "dataset" as const } : {}) } : undefined} />
    </div>
  );
}
