import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { WorkspaceForm } from "@/components/workspace/workspace-form";

export const metadata: Metadata = { title: "New workspace" };

export default function NewWorkspacePage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <PageHeader title="New workspace" description="Workspaces are private: only people you invite can see them." breadcrumb={[{ label: "Workspaces", href: "/workspaces" }, { label: "New" }]} />
      <Card className="p-6">
        <WorkspaceForm />
      </Card>
    </main>
  );
}
