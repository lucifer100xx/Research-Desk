"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type KeyboardCoordinateGetter,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { TASK_STATUS, type TaskStatus } from "@/lib/constants";
import { moveTask } from "@/server/actions/tasks";
import { cn } from "@/lib/utils";
import { TaskCardView } from "./task-card";
import type { TaskCard } from "./types";

type Columns = Record<TaskStatus, TaskCard[]>;

function group(tasks: TaskCard[]): Columns {
  const cols: Columns = { todo: [], in_progress: [], in_review: [], completed: [] };
  for (const t of [...tasks].sort((a, b) => a.position - b.position)) cols[t.status].push(t);
  return cols;
}

function findColumn(cols: Columns, id: string): TaskStatus | null {
  if (id in cols) return id as TaskStatus;
  for (const s of Object.keys(cols) as TaskStatus[]) if (cols[s].some((t) => t.id === id)) return s;
  return null;
}

function positionBetween(list: TaskCard[], index: number) {
  const prev = list[index - 1]?.position;
  const next = list[index + 1]?.position;
  if (prev === undefined && next === undefined) return 1024;
  if (prev === undefined) return next! - 1024;
  if (next === undefined) return prev + 1024;
  return (prev + next) / 2;
}

const DOT: Record<TaskStatus, string> = { todo: "bg-line-strong", in_progress: "bg-peach", in_review: "bg-lavender", completed: "bg-sage" };

export function TaskBoard({
  workspaceId,
  tasks,
  canEdit,
  onAdd,
}: {
  workspaceId: string;
  tasks: TaskCard[];
  canEdit: boolean;
  onAdd?: (status: TaskStatus) => void;
}) {
  const router = useRouter();
  const [cols, setCols] = React.useState<Columns>(() => group(tasks));
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const origin = React.useRef<TaskStatus | null>(null);
  const colsRef = React.useRef(cols);
  React.useEffect(() => {
    colsRef.current = cols;
  }, [cols]);

  // Pick the column under the card's centre first, then the nearest card inside it.
  // closestCorners alone tends to grab the neighbouring column on wide layouts.
  const collisionDetection = React.useCallback<CollisionDetection>((args) => {
    const r = args.collisionRect;
    const cx = r.left + r.width / 2;
    const columnIds = TASK_STATUS.map((x) => x.value as string);
    const column = args.droppableContainers.find((c) => {
      if (!columnIds.includes(String(c.id))) return false;
      const rect = args.droppableRects.get(c.id);
      return rect ? cx >= rect.left && cx <= rect.right : false;
    });
    if (!column) return closestCorners(args);
    const ids = new Set(colsRef.current[column.id as TaskStatus].map((t) => t.id));
    const cards = closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((c) => ids.has(String(c.id))) });
    return cards.length ? cards : [{ id: column.id }];
  }, []);

  // Left/right jump a whole column; up/down reorder within one.
  const coordinateGetter = React.useCallback<KeyboardCoordinateGetter>((event, args) => {
    if (event.code === "ArrowRight" || event.code === "ArrowLeft") {
      event.preventDefault();
      const { active, droppableRects } = args.context;
      const current = active ? findColumn(colsRef.current, String(active.id)) : null;
      if (!current) return undefined;
      const order = TASK_STATUS.map((x) => x.value);
      const target = order[order.indexOf(current) + (event.code === "ArrowRight" ? 1 : -1)];
      const rect = target ? droppableRects.get(target) : undefined;
      return rect ? { x: rect.left + 12, y: rect.top + 12 } : undefined;
    }
    return sortableKeyboardCoordinates(event, args);
  }, []);

  // Server data wins whenever it changes (after refresh or another member's edit).
  const [seen, setSeen] = React.useState(tasks);
  if (seen !== tasks) {
    setSeen(tasks);
    setCols(group(tasks));
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter }),
  );

  const persist = async (id: string, to: TaskStatus, position?: number) => {
    const res = await moveTask(workspaceId, id, to, position);
    if (!res.ok) {
      toast.error(res.error);
      setCols(group(tasks));
      return;
    }
    if (res.data.note) toast.message(res.data.note);
    router.refresh();
  };

  const moveByMenu = (task: TaskCard, to: TaskStatus) => {
    setCols((c) => {
      const next = { ...c, [task.status]: c[task.status].filter((t) => t.id !== task.id) };
      next[to] = [...c[to], { ...task, status: to }];
      return next;
    });
    const last = cols[to].at(-1)?.position ?? 0;
    void persist(task.id, to, last + 1024);
  };

  const onDragStart = (e: DragStartEvent) => {
    setActiveId(String(e.active.id));
    origin.current = findColumn(cols, String(e.active.id));
  };

  const onDragOver = (e: DragOverEvent) => {
    const { active, over } = e;
    if (!over) return;
    const from = findColumn(cols, String(active.id));
    const to = findColumn(cols, String(over.id));
    if (!from || !to || from === to) return;
    setCols((c) => {
      const moving = c[from].find((t) => t.id === active.id);
      if (!moving) return c;
      const overIndex = c[to].findIndex((t) => t.id === over.id);
      const insertAt = overIndex >= 0 ? overIndex : c[to].length;
      const target = [...c[to]];
      target.splice(insertAt, 0, { ...moving, status: to });
      return { ...c, [from]: c[from].filter((t) => t.id !== active.id), [to]: target };
    });
  };

  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    setActiveId(null);
    if (!over) return setCols(group(tasks));
    const col = findColumn(cols, String(active.id));
    if (!col) return;
    const list = [...cols[col]];
    const from = list.findIndex((t) => t.id === active.id);
    const overIndex = list.findIndex((t) => t.id === over.id);
    const to = overIndex >= 0 ? overIndex : list.length - 1;
    if (from !== to) {
      const [m] = list.splice(from, 1);
      list.splice(to, 0, m);
    }
    const index = list.findIndex((t) => t.id === active.id);
    const position = positionBetween(list, index);
    list[index] = { ...list[index], position };
    setCols((c) => ({ ...c, [col]: list }));
    const original = tasks.find((t) => t.id === active.id);
    if (original && (original.status !== col || original.position !== position)) void persist(String(active.id), col, position);
  };

  const active = activeId ? Object.values(cols).flat().find((t) => t.id === activeId) : null;
  const title = (id: string | number) => Object.values(colsRef.current).flat().find((t) => t.id === id)?.title ?? "Task";
  const columnOf = (id: string | number | undefined) => {
    const c = id === undefined ? null : findColumn(colsRef.current, String(id));
    return c ? TASK_STATUS.find((x) => x.value === c)!.label : "nowhere";
  };
  const announcements: Announcements = {
    onDragStart: ({ active: a }) => `Picked up ${title(a.id)}.`,
    onDragOver: ({ active: a, over }) => `${title(a.id)} is over ${columnOf(over?.id)}.`,
    onDragEnd: ({ active: a, over }) => (over ? `Dropped ${title(a.id)} in ${columnOf(over.id)}.` : `${title(a.id)} was dropped outside the board.`),
    onDragCancel: ({ active: a }) => `Cancelled. ${title(a.id)} went back to where it was.`,
  };

  return (
    <DndContext
      id="task-board"
      sensors={sensors}
      collisionDetection={collisionDetection}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={() => {
        setActiveId(null);
        setCols(group(tasks));
      }}
      accessibility={{
        announcements,
        screenReaderInstructions: { draggable: "Press space or enter to pick up a task. Use left and right arrows to change column, up and down to reorder, then space or enter to drop it. Press escape to cancel." },
      }}
    >
      <div className="scrollbar-thin -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0 lg:grid lg:grid-cols-4 lg:overflow-visible">
        {TASK_STATUS.map((s) => (
          <Column key={s.value} status={s.value} label={s.label} tasks={cols[s.value]} canEdit={canEdit} onAdd={onAdd}>
            {cols[s.value].map((t) => (
              <SortableCard key={t.id} task={t} href={`/w/${workspaceId}/tasks/${t.id}`} canEdit={canEdit} onMove={(to) => moveByMenu(t, to)} />
            ))}
          </Column>
        ))}
      </div>
      <DragOverlay>{active ? <TaskCardView task={active} href="#" canMove={false} dragging /> : null}</DragOverlay>
    </DndContext>
  );
}

function Column({
  status,
  label,
  tasks,
  canEdit,
  onAdd,
  children,
}: {
  status: TaskStatus;
  label: string;
  tasks: TaskCard[];
  canEdit: boolean;
  onAdd?: (status: TaskStatus) => void;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section aria-label={label} className="flex w-[82vw] max-w-[320px] shrink-0 snap-start flex-col rounded-2xl border border-line bg-card-muted/60 lg:w-auto lg:max-w-none">
      <header className="flex items-center justify-between px-3.5 pb-2 pt-3">
        <h2 className="flex items-center gap-2 font-sans text-[13.5px] font-semibold text-heading">
          <span className={cn("size-2 rounded-full", DOT[status])} /> {label}
          <span className="rounded-full bg-card px-1.5 text-[11.5px] font-medium text-muted">{tasks.length}</span>
        </h2>
        {canEdit && onAdd && status !== "completed" ? (
          <button type="button" onClick={() => onAdd(status)} className="rounded-md p-1 text-muted hover:bg-card hover:text-primary" aria-label={`Add task to ${label}`}>
            <Plus className="size-4" />
          </button>
        ) : null}
      </header>
      <SortableContext id={status} items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div ref={setNodeRef} className={cn("flex min-h-[120px] flex-1 flex-col gap-2.5 rounded-b-2xl px-2.5 pb-3", isOver && "bg-primary-soft/40")}>
          {children}
          {tasks.length === 0 ? <p className="py-6 text-center text-[12.5px] text-muted">{canEdit ? "Drop a task here" : "Nothing here"}</p> : null}
        </div>
      </SortableContext>
    </section>
  );
}

function SortableCard({ task, href, canEdit, onMove }: { task: TaskCard; href: string; canEdit: boolean; onMove: (to: TaskStatus) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id, disabled: !canEdit });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(isDragging && "opacity-40")}
    >
      <TaskCardView
        task={task}
        href={href}
        canMove={canEdit}
        onMove={onMove}
        handleProps={canEdit ? { ...attributes, ...listeners, role: "group", "aria-roledescription": "Draggable task", "aria-label": task.title } : undefined}
      />
    </div>
  );
}
