import * as React from "react";
import { cn } from "@/lib/utils";
import type { Tone } from "@/lib/constants";

const tones: Record<Tone, string> = {
  sage: "bg-sage-soft text-sage-ink border-sage/40",
  peach: "bg-peach-soft text-peach-ink border-peach",
  lavender: "bg-lavender-soft text-lavender-ink border-lavender",
  neutral: "bg-card-muted text-muted border-line",
  danger: "bg-danger-soft text-danger border-danger/30",
  primary: "bg-primary-soft text-primary border-primary/30",
};

export function Badge({
  tone = "neutral",
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-[12px] font-medium leading-5",
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}

export function Pill({
  active,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button
      type="button"
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition-colors",
        active ? "border-primary bg-primary text-white" : "border-line bg-card text-ink hover:border-line-strong",
        className,
      )}
      {...props}
    />
  );
}

/** Static rounded label, e.g. a resource type or a tag. Not interactive on its own. */
export function Chip({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn("inline-flex h-7 items-center gap-1 rounded-full border border-line bg-card px-3 text-[12.5px] font-medium text-ink", className)}
      {...props}
    />
  );
}
