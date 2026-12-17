import type { TaskPriority, TaskStatus } from "@/lib/constants";

export type TaskCard = {
  id: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  due_date: string | null;
  start_date: string | null;
  position: number;
  requires_approval: boolean;
  parent_id: string | null;
  assignees: { id: string; name: string }[];
  checklist: { done: number; total: number };
  subtasks: number;
  resources: number;
  comments: number;
};

export type PersonOption = { id: string; name: string };
export type Option = { id: string; label: string };
