import type { Database } from "@/lib/supabase/database.types";

type Enums = Database["public"]["Enums"];
export type ResourceType = Enums["resource_type"];
export type ReviewStatus = Enums["review_status"];
export type FindingStatus = Enums["finding_status"];
export type TaskStatus = Enums["task_status"];
export type TaskPriority = Enums["task_priority"];
export type WorkspaceType = Enums["workspace_type"];
export type Confidence = Enums["confidence_level"];
export type ScreeningStatus = Enums["screening_status"];

export const RESOURCE_TYPES: { value: ResourceType; label: string; short: string }[] = [
  { value: "paper", label: "Research paper", short: "Paper" },
  { value: "pdf", label: "PDF", short: "PDF" },
  { value: "journal_article", label: "Journal article", short: "Article" },
  { value: "website", label: "Website link", short: "Link" },
  { value: "book", label: "Book", short: "Book" },
  { value: "report", label: "Report", short: "Report" },
  { value: "dataset", label: "Dataset", short: "Dataset" },
  { value: "spreadsheet", label: "CSV or Excel", short: "CSV" },
  { value: "document", label: "Word document", short: "Doc" },
  { value: "image", label: "Image", short: "Image" },
  { value: "video", label: "Video link", short: "Video" },
  { value: "audio", label: "Audio", short: "Audio" },
  { value: "code", label: "Code repository", short: "Code" },
  { value: "note", label: "Text note", short: "Note" },
  { value: "other", label: "Other attachment", short: "Other" },
];
export const RESOURCE_TYPE_LABEL = Object.fromEntries(RESOURCE_TYPES.map((t) => [t.value, t.short])) as Record<ResourceType, string>;

export type Tone = "sage" | "peach" | "lavender" | "neutral" | "danger" | "primary";

export const REVIEW_STATUS: Record<ReviewStatus, { label: string; tone: Tone }> = {
  collected: { label: "Collected", tone: "neutral" },
  pending_review: { label: "Pending", tone: "peach" },
  under_review: { label: "In Review", tone: "lavender" },
  verified: { label: "Verified", tone: "sage" },
  changes_requested: { label: "Changes requested", tone: "peach" },
  rejected: { label: "Rejected", tone: "danger" },
};

export const FINDING_STATUS: Record<FindingStatus, { label: string; tone: Tone }> = {
  draft: { label: "Draft", tone: "neutral" },
  submitted: { label: "Submitted", tone: "peach" },
  in_review: { label: "In Review", tone: "lavender" },
  changes_requested: { label: "Changes requested", tone: "peach" },
  verified: { label: "Verified", tone: "sage" },
  rejected: { label: "Rejected", tone: "danger" },
};

export const TASK_STATUS: { value: TaskStatus; label: string; tone: Tone }[] = [
  { value: "todo", label: "To Do", tone: "neutral" },
  { value: "in_progress", label: "In Progress", tone: "peach" },
  { value: "in_review", label: "In Review", tone: "lavender" },
  { value: "completed", label: "Completed", tone: "sage" },
];
export const TASK_STATUS_LABEL = Object.fromEntries(TASK_STATUS.map((s) => [s.value, s.label])) as Record<TaskStatus, string>;

export const TASK_PRIORITY: Record<TaskPriority, { label: string; tone: Tone }> = {
  low: { label: "Low", tone: "neutral" },
  medium: { label: "Medium", tone: "sage" },
  high: { label: "High", tone: "peach" },
  urgent: { label: "Urgent", tone: "danger" },
};

export const WORKSPACE_TYPES: { value: WorkspaceType; label: string }[] = [
  { value: "thesis", label: "University thesis" },
  { value: "academic", label: "Academic research" },
  { value: "group_assignment", label: "Group assignment" },
  { value: "market", label: "Market research" },
  { value: "case_study", label: "Case study" },
  { value: "personal", label: "Personal research" },
  { value: "custom", label: "Custom research project" },
];
export const WORKSPACE_TYPE_LABEL = Object.fromEntries(WORKSPACE_TYPES.map((t) => [t.value, t.label])) as Record<WorkspaceType, string>;

export const WORKSPACE_COLORS = ["sage", "peach", "lavender", "terracotta", "sand"] as const;
export type WorkspaceColor = (typeof WORKSPACE_COLORS)[number];

export const WORKSPACE_ICONS = ["book-open", "graduation-cap", "flask-conical", "bar-chart-3", "shield", "leaf", "globe", "brain", "scale", "landmark"] as const;

export const CONFIDENCE: Record<Confidence, { label: string; tone: Tone }> = {
  low: { label: "Low confidence", tone: "neutral" },
  medium: { label: "Medium confidence", tone: "peach" },
  high: { label: "High confidence", tone: "sage" },
};

export const SCREENING: Record<ScreeningStatus, { label: string; tone: Tone }> = {
  pending: { label: "Pending screening", tone: "neutral" },
  included: { label: "Included", tone: "sage" },
  excluded: { label: "Excluded", tone: "danger" },
};

export const NOTIFICATION_TYPES: { key: string; label: string; description: string }[] = [
  { key: "invitation", label: "Invitations", description: "Someone invites you to a workspace" },
  { key: "task", label: "Task assignments", description: "You're assigned a task" },
  { key: "deadline", label: "Deadlines", description: "Your tasks are due soon or overdue" },
  { key: "review", label: "Reviews", description: "Review requests, approvals, rejections and change requests" },
  { key: "comment", label: "Comments", description: "Comments on your resources, findings, notes and tasks" },
  { key: "mention", label: "Mentions", description: "Someone @mentions you" },
  { key: "announcement", label: "Announcements", description: "Leaders and supervisors post an announcement" },
  { key: "feedback", label: "Supervisor feedback", description: "Formal feedback on your work" },
  { key: "member", label: "Team changes", description: "People you invited join" },
];
