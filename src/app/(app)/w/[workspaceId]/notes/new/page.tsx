import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getWorkspaceContext, isUuid } from "@/server/session";
import { getFolders } from "@/server/queries";
import { canParticipate } from "@/lib/permissions";
import { PageHeader } from "@/components/ui/misc";
import { NewNoteForm } from "@/components/notes/new-note-form";

export const metadata: Metadata = { title: "New note" };

export default async function NewNotePage({ params, searchParams }: { params: Promise<{ workspaceId: string }>; searchParams: Promise<{ resource?: string; folder?: string }> }) {
  const { workspaceId } = await params;
  const sp = await searchParams;
  const { supabase, role, workspace } = await getWorkspaceContext(workspaceId);
  if (!canParticipate(role) || workspace.archived_at) redirect(`/w/${workspaceId}/notes`);
  const [folders, { data: resources }] = await Promise.all([
    getFolders(workspaceId, "notes"),
    supabase.from("resources").select("id, title").eq("workspace_id", workspaceId).is("deleted_at", null).order("created_at", { ascending: false }).limit(300),
  ]);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="New note" breadcrumb={[{ label: "Research Notes", href: `/w/${workspaceId}/notes` }, { label: "New note" }]} />
      <NewNoteForm
        workspaceId={workspaceId}
        folders={folders}
        resources={resources ?? []}
        defaultResource={isUuid(sp.resource) ? sp.resource : undefined}
        defaultFolder={isUuid(sp.folder) ? sp.folder : undefined}
      />
    </div>
  );
}
