import type { Metadata } from "next";
import Link from "next/link";
import { Waypoints } from "lucide-react";
import { getWorkspaceContext } from "@/server/session";
import { loadGraph } from "@/server/graph";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { KnowledgeGraph } from "@/components/graph/knowledge-graph";

export const metadata: Metadata = { title: "Knowledge Graph" };

export default async function GraphPage({ params }: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await params;
  const { supabase } = await getWorkspaceContext(workspaceId);
  const graph = await loadGraph(supabase, workspaceId);
  const base = `/w/${workspaceId}`;

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader
        title="Knowledge Graph"
        description="How your questions, sources, findings, notes and tasks connect, drawn from the links your team has made."
      />
      {graph.nodes.length ? (
        <KnowledgeGraph graph={{ nodes: graph.nodes, edges: graph.edges }} truncated={graph.truncated} />
      ) : (
        <EmptyState
          icon={<Waypoints className="size-6" />}
          title="Nothing to map yet"
          description="The graph fills in as you add research questions, collect sources and cite them in findings."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button size="sm" asChild>
                <Link href={`${base}/library/new`}>Add a source</Link>
              </Button>
              <Button size="sm" variant="secondary" asChild>
                <Link href={`${base}/settings#questions`}>Add research questions</Link>
              </Button>
            </div>
          }
        />
      )}
    </div>
  );
}
