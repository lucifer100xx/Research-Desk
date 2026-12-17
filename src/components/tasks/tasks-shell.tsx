"use client";

import * as React from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { TaskStatus } from "@/lib/constants";
import { TaskBoard } from "./task-board";
import { TaskFormDialog } from "./task-form-dialog";
import type { Option, PersonOption, TaskCard } from "./types";

/** Client wrapper: owns the "new task" dialog so the board, list and header button share it. */
export function TasksShell({
  workspaceId,
  view,
  tasks,
  people,
  milestones,
  questions,
  canEdit,
  children,
}: {
  workspaceId: string;
  view: "board" | "list" | "calendar";
  tasks: TaskCard[];
  people: PersonOption[];
  milestones: Option[];
  questions: Option[];
  canEdit: boolean;
  children?: React.ReactNode;
}) {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [manualOpen, setOpen] = React.useState(false);
  // The header button is a plain ?new=1 link, so it works before hydration too.
  const open = manualOpen || sp.get("new") === "1";
  const [status, setStatus] = React.useState<TaskStatus>("todo");

  const openFor = (s: TaskStatus) => {
    setStatus(s);
    setOpen(true);
  };

  return (
    <>
      {canEdit ? (
        <div className="fixed bottom-20 right-4 z-30 lg:hidden">
          <Button size="lg" className="rounded-full shadow-lg" onClick={() => openFor("todo")}>
            <Plus /> Task
          </Button>
        </div>
      ) : null}
      {view === "board" ? <TaskBoard workspaceId={workspaceId} tasks={tasks} canEdit={canEdit} onAdd={openFor} /> : children}
      {canEdit ? (
        <TaskFormDialog
          key={status}
          workspaceId={workspaceId}
          open={open}
          onOpenChange={(o) => {
            setOpen(o);
            if (!o && sp.get("new")) {
              const next = new URLSearchParams(sp.toString());
              next.delete("new");
              router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
            }
          }}
          people={people}
          milestones={milestones}
          questions={questions}
          defaultStatus={status}
        />
      ) : null}
    </>
  );
}
