import { DICTIONARIES, type Dictionary } from "@/lib/i18n";
import type { TaskStatus } from "@/lib/constants";

export type ActivityRow = {
  id: number;
  action: string;
  entity_type: string;
  entity_id: string | null;
  entity_title: string | null;
  metadata: unknown;
  created_at: string;
  actor_id: string | null;
};

export function describeActivity(a: ActivityRow, t: Dictionary = DICTIONARIES.en): { verb: string; object: string | null } {
  const verb = t.activity[a.action] ?? a.action.replace(/[._]/g, " ");
  if (a.action.startsWith("member.")) return { verb, object: a.action === "member.role_changed" ? a.entity_title : null };
  const meta = (a.metadata ?? {}) as Record<string, string>;
  if (a.action === "task.moved" && meta.to) {
    const to = t.taskStatus[meta.to as TaskStatus] ?? meta.to.replace("_", " ");
    return { verb, object: `${a.entity_title ?? "—"} → ${to}` };
  }
  return { verb, object: a.entity_title };
}

export function activityHref(workspaceId: string, a: ActivityRow): string | null {
  if (!a.entity_id) return null;
  const base = `/w/${workspaceId}`;
  switch (a.entity_type) {
    case "resource": return `${base}/library/${a.entity_id}`;
    case "finding": return `${base}/findings/${a.entity_id}`;
    case "note": return `${base}/notes/${a.entity_id}`;
    case "task": return `${base}/tasks?task=${a.entity_id}`;
    case "literature_review": return `${base}/literature/${a.entity_id}`;
    case "member": return `${base}/team/${a.entity_id}`;
    case "research_gap": return `${base}/literature?view=gaps`;
    default: return null;
  }
}
