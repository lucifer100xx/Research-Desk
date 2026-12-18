import type { Metadata } from "next";
import { fmt } from "@/lib/i18n";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getWorkspaceContext, getDict } from "@/server/session";
import { canEdit, canManage } from "@/lib/permissions";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { WorkspaceForm, type WorkspaceFields } from "@/components/settings/workspace-form";
import { ResearchQuestions } from "@/components/settings/research-questions";
import { ArchiveWorkspaceButton, DeleteWorkspaceButton, SelfReviewToggle } from "@/components/settings/workspace-danger";
import { WORKSPACE_COLORS, WORKSPACE_ICONS } from "@/lib/constants";

export const metadata: Metadata = { title: "Workspace settings" };

export default async function WorkspaceSettingsPage({ params }: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await params;
  const t = await getDict();
  const { supabase, workspace, role } = await getWorkspaceContext(workspaceId);
  const [{ data: questions }, { data: findingLinks }, { data: taskLinks }] = await Promise.all([
    supabase.from("research_questions").select("id, question").eq("workspace_id", workspaceId).order("position").order("created_at"),
    supabase.from("finding_questions").select("question_id").eq("workspace_id", workspaceId),
    supabase.from("tasks").select("research_question_id").eq("workspace_id", workspaceId).not("research_question_id", "is", null),
  ]);

  const count = (ids: (string | null)[]) => ids.reduce<Record<string, number>>((acc, id) => (id ? { ...acc, [id]: (acc[id] ?? 0) + 1 } : acc), {});
  const fCount = count((findingLinks ?? []).map((f) => f.question_id));
  const tCount = count((taskLinks ?? []).map((t) => t.research_question_id));

  const isOwner = role === "owner";
  const archived = !!workspace.archived_at;
  const initial: WorkspaceFields = {
    name: workspace.name,
    description: workspace.description ?? "",
    type: workspace.type,
    objectives: workspace.objectives ?? "",
    institution: workspace.institution ?? "",
    supervisor_name: workspace.supervisor_name ?? "",
    category: workspace.category ?? "",
    start_date: workspace.start_date ?? "",
    deadline: workspace.deadline ?? "",
    icon: (WORKSPACE_ICONS as readonly string[]).includes(workspace.icon) ? (workspace.icon as WorkspaceFields["icon"]) : "book-open",
    color: (WORKSPACE_COLORS as readonly string[]).includes(workspace.color) ? (workspace.color as WorkspaceFields["color"]) : "sage",
    tags: workspace.tags.join(", "),
  };

  return (
    <div className="max-w-3xl">
      <PageHeader
        title={t.pages.settings.title}
        description={role === "owner" ? t.pages.settings.youAreOwner : fmt(t.pages.settings.youAre, { role: t.role[role] })}
      />

      <div className="space-y-6">
        <Card>
          <CardHeader title="Details" description="What this project is about. Shown on the overview and on exported reports." />
          <CardBody>
            <WorkspaceForm workspaceId={workspaceId} initial={initial} readOnly={!canManage(role)} />
          </CardBody>
        </Card>

        <Card id="questions" className="scroll-mt-20">
          <CardHeader title="Research questions" description="Findings, tasks and literature can be tied back to these." />
          <CardBody>
            <ResearchQuestions
              workspaceId={workspaceId}
              canEdit={canEdit(role) && !archived}
              questions={(questions ?? []).map((q) => ({ ...q, findings: fCount[q.id] ?? 0, tasks: tCount[q.id] ?? 0 }))}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Review policy" description="Who can mark evidence as verified." />
          <CardBody className="space-y-3">
            <SelfReviewToggle workspaceId={workspaceId} value={workspace.allow_self_review} isOwner={isOwner} />
            <p className="text-[12.5px] text-muted">
              Verification is always a person&apos;s decision. Nothing in ResearchDesk, including the optional AI assistant, marks evidence as verified on its own.
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Members and access" description="Invite people, change roles and transfer ownership on the team page." />
          <CardBody>
            <Link href={`/w/${workspaceId}/team`} className="inline-flex items-center gap-1.5 text-[14px] font-medium text-primary hover:underline">
              Manage the team <ArrowRight className="h-4 w-4" />
            </Link>
          </CardBody>
        </Card>

        {isOwner ? (
          <Card className="border-danger/30">
            <CardHeader title="Archive or delete" description="Archiving keeps everything but makes the workspace read-only. Deleting removes it for everyone." />
            <CardBody className="flex flex-wrap gap-2">
              <ArchiveWorkspaceButton workspaceId={workspaceId} archived={archived} />
              <DeleteWorkspaceButton workspaceId={workspaceId} name={workspace.name} />
            </CardBody>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
