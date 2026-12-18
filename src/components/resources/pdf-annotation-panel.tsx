"use client";

import * as React from "react";
import { Eye, EyeOff, Highlighter, Lock, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ANNOTATION_COLORS, ANNOTATION_FILL, ANNOTATION_LABEL, type Annotation, type AnnotationColor } from "@/lib/annotations";
import { deleteAnnotation, updateAnnotation } from "@/server/actions/annotations";
import { cn, timeAgo } from "@/lib/utils";

export function ColorSwatches({
  value,
  onChange,
  size = "md",
  label = "Highlight colour",
}: {
  value: AnnotationColor;
  onChange: (c: AnnotationColor) => void;
  size?: "sm" | "md";
  label?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex items-center gap-1">
      {ANNOTATION_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          aria-label={ANNOTATION_LABEL[c]}
          onClick={() => onChange(c)}
          className={cn(
            "rounded-full border border-black/10 transition",
            size === "sm" ? "size-4" : "size-5",
            value === c ? "ring-2 ring-primary ring-offset-1 ring-offset-card" : "hover:scale-110",
          )}
          style={{ background: ANNOTATION_FILL[c].replace(/[\d.]+\)$/, "0.85)") }}
        />
      ))}
    </div>
  );
}

type Props = {
  annotations: Annotation[];
  page: number;
  selectedId: string | null;
  userId: string;
  canModerate: boolean;
  loading: boolean;
  onSelect: (a: Annotation) => void;
  onChanged: () => void;
};

export function AnnotationPanel({ annotations, page, selectedId, userId, canModerate, loading, onSelect, onChanged }: Props) {
  const [scope, setScope] = React.useState<"page" | "all">("all");
  const [mineOnly, setMineOnly] = React.useState(false);
  const shown = annotations.filter((a) => (scope === "all" || a.page === page) && (!mineOnly || a.author_id === userId));
  const selectedRef = React.useRef<HTMLLIElement>(null);

  React.useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selectedId]);

  return (
    <aside aria-label="Annotations" className="flex min-h-0 flex-col rounded-xl border border-line bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2.5">
        <h3 className="flex items-center gap-1.5 font-heading text-[15px] font-semibold text-heading">
          <Highlighter className="size-4 text-primary" /> Annotations
          <span className="text-[12.5px] font-normal text-muted">{annotations.length}</span>
        </h3>
        <div className="ml-auto flex rounded-md border border-line p-0.5 text-[12px]" role="group" aria-label="Show annotations from">
          {(["all", "page"] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={scope === s}
              onClick={() => setScope(s)}
              className={cn("rounded px-2 py-0.5", scope === s ? "bg-primary-soft text-primary" : "text-muted hover:text-ink")}
            >
              {s === "all" ? "All pages" : "This page"}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-1.5 text-[12px] text-muted">
          <input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} className="accent-[var(--primary)]" />
          Mine only
        </label>
      </div>
      <ul className="scrollbar-thin max-h-[70vh] flex-1 divide-y divide-line overflow-auto">
        {loading && !annotations.length ? <li className="px-3 py-6 text-center text-[13px] text-muted">Loading annotations…</li> : null}
        {!loading && !shown.length ? (
          <li className="px-4 py-8 text-center text-[13px] leading-relaxed text-muted">
            {annotations.length ? "Nothing matches these filters." : "No annotations yet. Select text in the PDF and choose a colour to highlight it."}
          </li>
        ) : null}
        {shown.map((a) => (
          <AnnotationItem
            key={a.id}
            ref={a.id === selectedId ? selectedRef : undefined}
            a={a}
            selected={a.id === selectedId}
            mine={a.author_id === userId}
            canDelete={a.author_id === userId || (canModerate && a.visibility === "shared")}
            onSelect={() => onSelect(a)}
            onChanged={onChanged}
          />
        ))}
      </ul>
    </aside>
  );
}

function AnnotationItem({
  a,
  selected,
  mine,
  canDelete,
  onSelect,
  onChanged,
  ref,
}: {
  a: Annotation;
  selected: boolean;
  mine: boolean;
  canDelete: boolean;
  onSelect: () => void;
  onChanged: () => void;
  ref?: React.Ref<HTMLLIElement>;
}) {
  const [editing, setEditing] = React.useState(false);
  const [note, setNote] = React.useState(a.note ?? "");
  const [pending, start] = React.useTransition();

  const save = (patch: Parameters<typeof updateAnnotation>[0]) =>
    start(async () => {
      const r = await updateAnnotation(patch);
      if (!r.ok) return void toast.error(r.error);
      setEditing(false);
      onChanged();
    });

  return (
    <li ref={ref} className={cn("group px-3 py-2.5", selected && "bg-primary-soft/60")}>
      <button type="button" onClick={onSelect} className="flex w-full items-start gap-2 text-left" aria-label={`Go to annotation on page ${a.page}`}>
        <span className="mt-1 size-2.5 shrink-0 rounded-full" style={{ background: ANNOTATION_FILL[a.color].replace(/[\d.]+\)$/, "0.9)") }} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-[11.5px] text-muted">
            <span className="font-medium text-ink">p. {a.page}</span>
            <span aria-hidden>·</span>
            <span className="truncate">{mine ? "You" : a.author_name || "Former member"}</span>
            {a.visibility === "private" ? (
              <span className="inline-flex items-center gap-0.5 rounded bg-card-muted px-1 py-px text-[10.5px]">
                <Lock className="size-2.5" /> Private
              </span>
            ) : null}
            <span className="ml-auto shrink-0">{timeAgo(a.created_at)}</span>
          </span>
          {a.quote ? <span className="mt-1 line-clamp-3 block font-heading text-[13px] italic leading-snug text-ink">“{a.quote}”</span> : null}
          {a.note && !editing ? <span className="mt-1 block whitespace-pre-wrap text-[13px] leading-snug text-body">{a.note}</span> : null}
        </span>
      </button>

      {editing ? (
        <div className="mt-2 space-y-2 pl-4.5">
          <label className="sr-only" htmlFor={`note-${a.id}`}>
            Note
          </label>
          <textarea
            id={`note-${a.id}`}
            value={note}
            maxLength={2000}
            rows={3}
            autoFocus
            onChange={(e) => setNote(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") save({ id: a.id, note });
              if (e.key === "Escape") setEditing(false);
            }}
            placeholder="Why does this passage matter?"
            className="w-full rounded-md border border-line bg-card px-2 py-1.5 text-[13px] text-ink focus:border-primary focus:outline-none"
          />
          <div className="flex items-center gap-2">
            <ColorSwatches size="sm" value={a.color} onChange={(color) => save({ id: a.id, color })} />
            <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button size="sm" disabled={pending} onClick={() => save({ id: a.id, note })}>
              Save note
            </Button>
          </div>
        </div>
      ) : mine || canDelete ? (
        <div className="mt-1.5 flex items-center gap-1 pl-4.5 opacity-100 transition sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
          {mine ? (
            <>
              <Button size="xs" variant="ghost" onClick={() => setEditing(true)}>
                <Pencil className="size-3" /> {a.note ? "Edit note" : "Add note"}
              </Button>
              <Button
                size="xs"
                variant="ghost"
                disabled={pending}
                onClick={() => save({ id: a.id, visibility: a.visibility === "shared" ? "private" : "shared" })}
              >
                {a.visibility === "shared" ? <EyeOff className="size-3" /> : <Eye className="size-3" />}
                {a.visibility === "shared" ? "Make private" : "Share with team"}
              </Button>
            </>
          ) : null}
          {canDelete ? (
            <Button
              size="xs"
              variant="ghost"
              className="text-muted hover:text-danger"
              disabled={pending}
              onClick={() => {
                if (!confirm(mine ? "Delete this annotation?" : "Delete this teammate's shared annotation?")) return;
                start(async () => {
                  const r = await deleteAnnotation(a.id);
                  if (!r.ok) return void toast.error(r.error);
                  onChanged();
                });
              }}
            >
              <Trash2 className="size-3" /> Delete
            </Button>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
