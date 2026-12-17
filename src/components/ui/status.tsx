import { Badge } from "./badge";
import { FINDING_STATUS, REVIEW_STATUS, TASK_PRIORITY, type FindingStatus, type ReviewStatus, type TaskPriority } from "@/lib/constants";

export function ReviewStatusBadge({ status }: { status: ReviewStatus }) {
  const s = REVIEW_STATUS[status];
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

export function FindingStatusBadge({ status }: { status: FindingStatus }) {
  const s = FINDING_STATUS[status];
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  const s = TASK_PRIORITY[priority];
  return <Badge tone={s.tone}>{s.label}</Badge>;
}
