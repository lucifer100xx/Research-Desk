"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/** Keeps a message list pinned to the newest message unless the reader has scrolled up. */
export function ScrollPane({ children, count, className, label }: { children: React.ReactNode; count: number; className?: string; label: string }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const atBottom = React.useRef(true);
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (el && atBottom.current) el.scrollTop = el.scrollHeight;
  }, [count]);
  return (
    <div
      ref={ref}
      role="log"
      aria-label={label}
      aria-live="polite"
      onScroll={(e) => {
        const el = e.currentTarget;
        atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
      }}
      className={cn("scrollbar-thin overflow-y-auto", className)}
    >
      {children}
    </div>
  );
}
