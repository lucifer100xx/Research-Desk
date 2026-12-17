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

const VERB: Record<string, string> = {
  "resource.created": "added",
  "resource.deleted": "moved to trash",
  "resource.restored": "restored",
  "finding.created": "drafted a finding",
  "note.created": "wrote a note",
  "note.shared": "shared a note",
  "task.created": "created a task",
  "task.completed": "completed",
  "task.moved": "moved",
  "literature.reviewed": "started reviewing",
  "literature.screened": "screened",
  "comment.created": "commented on",
  "feedback.created": "left feedback on",
  "member.joined": "joined the workspace",
  "member.left": "left the workspace",
  "member.role_changed": "changed the role of",
  "gap.created": "noted a research gap",
  "review.approved": "verified",
  "review.changes_requested": "requested changes on",
  "review.rejected": "rejected",
  "review.started": "started reviewing",
  "review.comment": "reviewed",
};

export function describeActivity(a: ActivityRow): { verb: string; object: string | null } {
  const verb = VERB[a.action] ?? a.action.replace(/[._]/g, " ");
  if (a.action.startsWith("member.")) return { verb, object: a.action === "member.role_changed" ? a.entity_title : null };
  const meta = (a.metadata ?? {}) as Record<string, string>;
  if (a.action === "task.moved" && meta.to) {
    return { verb: `moved`, object: `${a.entity_title ?? "a task"} → ${meta.to.replace("_", " ")}` };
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
