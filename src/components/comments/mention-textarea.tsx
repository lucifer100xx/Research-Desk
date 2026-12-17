"use client";

import * as React from "react";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

export type MentionPerson = { id: string; name: string };

/**
 * Textarea with an @-mention picker. Picked people are written as @[Name](id),
 * which the server turns into notifications.
 */
export const MentionTextarea = React.forwardRef<
  HTMLTextAreaElement,
  Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "onChange" | "value"> & {
    value: string;
    onValueChange: (v: string) => void;
    people: MentionPerson[];
    onSubmit?: () => void;
  }
>(function MentionTextarea({ value, onValueChange, people, onSubmit, className, ...props }, forwardedRef) {
  const ref = React.useRef<HTMLTextAreaElement | null>(null);
  const [query, setQuery] = React.useState<{ start: number; text: string } | null>(null);
  const [active, setActive] = React.useState(0);
  const pendingCaret = React.useRef<number | null>(null);

  const matches = React.useMemo(() => {
    if (!query) return [];
    const q = query.text.toLowerCase();
    return people.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 6);
  }, [query, people]);

  const detect = (el: HTMLTextAreaElement) => {
    const caret = el.selectionStart ?? 0;
    const before = el.value.slice(0, caret);
    const m = /(^|\s)@([\p{L}\p{N}._ -]{0,30})$/u.exec(before);
    if (m && !m[2].includes("  ")) {
      setQuery({ start: caret - m[2].length - 1, text: m[2] });
      setActive(0);
    } else setQuery(null);
  };

  const pick = (p: MentionPerson) => {
    const el = ref.current;
    if (!el || !query) return;
    const caret = el.selectionStart ?? value.length;
    const safe = p.name.replace(/[\[\]]/g, "");
    const token = `@[${safe}](${p.id}) `;
    const next = value.slice(0, query.start) + token + value.slice(caret);
    pendingCaret.current = query.start + token.length;
    onValueChange(next);
    setQuery(null);
  };

  // Place the caret right after the inserted mention as soon as React commits the
  // new value, so keystrokes typed immediately afterwards land after it too.
  React.useLayoutEffect(() => {
    const el = ref.current;
    const pos = pendingCaret.current;
    if (el && pos != null && el.value.length >= pos) {
      pendingCaret.current = null;
      el.focus();
      el.setSelectionRange(pos, pos);
    }
  }, [value]);

  return (
    <div className="relative">
      <textarea
        ref={(el) => {
          ref.current = el;
          if (typeof forwardedRef === "function") forwardedRef(el);
          else if (forwardedRef) forwardedRef.current = el;
        }}
        value={value}
        onChange={(e) => {
          onValueChange(e.target.value);
          detect(e.target);
        }}
        onClick={(e) => detect(e.currentTarget)}
        onKeyDown={(e) => {
          if (matches.length) {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => (a + 1) % matches.length);
              return;
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => (a - 1 + matches.length) % matches.length);
              return;
            }
            if (e.key === "Enter" || e.key === "Tab") {
              e.preventDefault();
              pick(matches[active]);
              return;
            }
            if (e.key === "Escape") {
              setQuery(null);
              return;
            }
          }
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && onSubmit) {
            e.preventDefault();
            onSubmit();
          }
        }}
        onBlur={() => setTimeout(() => setQuery(null), 150)}
        aria-autocomplete="list"
        className={cn(
          "block w-full resize-y rounded-lg border border-line bg-card px-3 py-2 text-[14px] text-ink placeholder:text-muted/70 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15",
          className,
        )}
        {...props}
      />
      {matches.length ? (
        <ul role="listbox" className="absolute bottom-full left-0 z-30 mb-1 w-64 overflow-hidden rounded-lg border border-line bg-card py-1 shadow-lg">
          {matches.map((p, i) => (
            <li key={p.id} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(p);
                }}
                className={cn("flex w-full items-center gap-2 px-3 py-1.5 text-left text-[13px]", i === active ? "bg-primary-soft text-primary" : "hover:bg-card-muted")}
              >
                <Avatar id={p.id} name={p.name} size={20} />
                {p.name}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
});
