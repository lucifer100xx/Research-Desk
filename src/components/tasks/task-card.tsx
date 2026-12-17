"use client";

import * as React from "react";
import Link from "next/link";
import { CalendarDays, CheckSquare, GitBranch, Link2, MessageSquare, MoreHorizontal, ShieldCheck } from "lucide-react";
import { AvatarStack } from "@/components/ui/avatar";
import { PriorityBadge } from "@/components/ui/status";
import { Dropdown, DropdownContent, DropdownItem, DropdownLabel, DropdownTrigger } from "@/components/ui/dropdown";
import { TASK_STATUS, type TaskStatus } from "@/lib/constants";
import { cn, formatShortDate, isOverdue } from "@/lib/utils";
import type { TaskCard as Task } from "./types";

export function TaskCardView({
  task,
  href,
  onMove,
  canMove,
  dragging,
  handleProps,
}: {
  task: Task;
  href: string;
  onMove?: (to: TaskStatus) => void;
  canMove: boolean;
  dragging?: boolean;
  handleProps?: React.HTMLAttributes<HTMLDivElement>;
}) {
  const overdue = isOverdue(task.due_date, task.status);
  return (
    <div
      className={cn(
        "group relative rounded-xl border border-line bg-card p-3.5 shadow-soft transition-shadow",
        dragging ? "rotate-1 shadow-lg ring-2 ring-primary/30" : "hover:border-line-strong",
      )}
      {...handleProps}
    >
      <div className="flex items-start gap-2">
        <Link href={href} className="min-w-0 flex-1 text-[14px] font-medium leading-snug text-heading after:absolute after:inset-0 hover:text-primary" draggable={false}>
          {task.title}
        </Link>
        {canMove && onMove ? (
          <Dropdown>
            <DropdownTrigger asChild>
              <button
                type="button"
                className="relative z-10 -mr-1 -mt-0.5 rounded-md p-1 text-muted opacity-70 hover:bg-card-muted hover:text-ink focus:opacity-100 group-hover:opacity-100"
                aria-label={`Move ${task.title}`}
                onPointerDown={(e) => e.stopPropagation()}
                onKeyDown={(e) => e.stopPropagation()}
              >
                <MoreHorizontal className="size-4" />
              </button>
            </DropdownTrigger>
            <DropdownContent align="end">
              <DropdownLabel>Move to</DropdownLabel>
              {TASK_STATUS.filter((s) => s.value !== task.status).map((s) => (
                <DropdownItem key={s.value} onSelect={() => onMove(s.value)}>{s.label}</DropdownItem>
              ))}
            </DropdownContent>
          </Dropdown>
        ) : null}
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <PriorityBadge priority={task.priority} />
        {task.requires_approval ? (
          <span className="inline-flex items-center gap-1 text-[11.5px] text-lavender-ink" title="Needs supervisor approval">
            <ShieldCheck className="size-3.5" /> Approval
          </span>
        ) : null}
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5 text-[12px] text-muted">
          {task.due_date ? (
            <span className={cn("inline-flex items-center gap-1", overdue && "font-medium text-danger")}>
              <CalendarDays className="size-3.5" /> {overdue ? "Overdue · " : ""}{formatShortDate(task.due_date)}
            </span>
          ) : null}
          {task.checklist.total ? (
            <span className="inline-flex items-center gap-1"><CheckSquare className="size-3.5" /> {task.checklist.done}/{task.checklist.total}</span>
          ) : null}
          {task.subtasks ? <span className="inline-flex items-center gap-1"><GitBranch className="size-3.5" /> {task.subtasks}</span> : null}
          {task.resources ? <span className="inline-flex items-center gap-1"><Link2 className="size-3.5" /> {task.resources}</span> : null}
          {task.comments ? <span className="inline-flex items-center gap-1"><MessageSquare className="size-3.5" /> {task.comments}</span> : null}
        </div>
        {task.assignees.length ? <AvatarStack people={task.assignees} size={22} max={3} /> : null}
      </div>
    </div>
  );
}
