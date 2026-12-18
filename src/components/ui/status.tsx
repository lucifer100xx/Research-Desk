"use client";

import { Badge } from "./badge";
import { useI18n } from "@/components/i18n-provider";
import { FINDING_STATUS, REVIEW_STATUS, TASK_PRIORITY, type FindingStatus, type ReviewStatus, type TaskPriority } from "@/lib/constants";

export function ReviewStatusBadge({ status }: { status: ReviewStatus }) {
  const { t } = useI18n();
  return <Badge tone={REVIEW_STATUS[status].tone}>{t.reviewStatus[status]}</Badge>;
}

export function FindingStatusBadge({ status }: { status: FindingStatus }) {
  const { t } = useI18n();
  return <Badge tone={FINDING_STATUS[status].tone}>{t.findingStatus[status]}</Badge>;
}

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  const { t } = useI18n();
  return <Badge tone={TASK_PRIORITY[priority].tone}>{t.priority[priority]}</Badge>;
}
