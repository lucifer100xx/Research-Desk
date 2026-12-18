import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { buildGraph, type Graph } from "@/lib/graph";

/** Most a workspace graph will draw. Past this the picture stops being readable anyway. */
export const GRAPH_LIMIT = 600;

/**
 * Loads everything the graph links, through the signed-in user's client, so RLS decides
 * what's included: private notes stay with their authors, other workspaces never appear.
 */
export async function loadGraph(supabase: SupabaseClient<Database>, workspaceId: string): Promise<Graph & { truncated: boolean }> {
  const ws = workspaceId;
  const [questions, findings, resources, notes, tasks, gaps, fq, fs, tr] = await Promise.all([
    supabase.from("research_questions").select("id, question").eq("workspace_id", ws).order("position"),
    supabase.from("findings").select("id, title, status").eq("workspace_id", ws).order("updated_at", { ascending: false }).limit(GRAPH_LIMIT),
    supabase
      .from("resources")
      .select("id, title, review_status, research_question_id")
      .eq("workspace_id", ws)
      .is("deleted_at", null)
      .order("updated_at", { ascending: false })
      .limit(GRAPH_LIMIT),
    supabase.from("notes").select("id, title, resource_id").eq("workspace_id", ws).is("deleted_at", null).limit(GRAPH_LIMIT),
    supabase.from("tasks").select("id, title, status, research_question_id").eq("workspace_id", ws).is("parent_id", null).limit(GRAPH_LIMIT),
    supabase.from("research_gaps").select("id, title, status, research_question_id, resource_ids").eq("workspace_id", ws).neq("status", "dismissed"),
    supabase.from("finding_questions").select("finding_id, question_id").eq("workspace_id", ws),
    supabase.from("finding_sources").select("finding_id, resource_id, note_id, kind").eq("workspace_id", ws),
    supabase.from("task_resources").select("task_id, resource_id").eq("workspace_id", ws),
  ]);
  const failed = [questions, findings, resources, notes, tasks, gaps, fq, fs, tr].find((r) => r.error);
  if (failed?.error) throw new Error(`Couldn't load the graph: ${failed.error.message}`);

  const graph = buildGraph(`/w/${ws}`, {
    questions: questions.data ?? [],
    findings: findings.data ?? [],
    resources: resources.data ?? [],
    notes: notes.data ?? [],
    tasks: tasks.data ?? [],
    gaps: gaps.data ?? [],
    findingQuestions: fq.data ?? [],
    findingSources: fs.data ?? [],
    taskResources: tr.data ?? [],
  });
  const truncated = [findings, resources, notes, tasks].some((r) => (r.data?.length ?? 0) >= GRAPH_LIMIT);
  return { ...graph, truncated };
}
