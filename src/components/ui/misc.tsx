import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  actions,
  breadcrumb,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  breadcrumb?: { label: string; href?: string }[];
  className?: string;
}) {
  return (
    <div className={cn("mb-6", className)}>
      {breadcrumb?.length ? (
        <nav aria-label="Breadcrumb" className="mb-2 flex flex-wrap items-center gap-1.5 text-[12.5px] text-muted">
          {breadcrumb.map((b, i) => (
            <span key={i} className="flex items-center gap-1.5">
              {i > 0 ? <span aria-hidden="true">/</span> : null}
              {b.href ? (
                <Link href={b.href} className="hover:text-ink">
                  {b.label}
                </Link>
              ) : (
                <span className="text-ink">{b.label}</span>
              )}
            </span>
          ))}
        </nav>
      ) : null}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-[26px] font-semibold leading-tight sm:text-[28px]">{title}</h1>
          {description ? <p className="mt-1 text-[14px] text-muted">{description}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-xl border border-dashed border-line-strong bg-card/60 px-6 py-12 text-center", className)}>
      {icon ? <div className="mb-3 text-primary [&_svg]:size-8 [&_svg]:stroke-[1.4]">{icon}</div> : null}
      <h3 className="text-[17px] font-semibold">{title}</h3>
      {description ? <p className="mt-1 max-w-md text-[13.5px] text-muted">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Stat({ label, value, hint, icon }: { label: string; value: React.ReactNode; hint?: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-line bg-card px-4 py-3.5 shadow-soft">
      <div className="flex items-center justify-between text-[12.5px] text-muted">
        <span>{label}</span>
        {icon ? <span className="text-primary [&_svg]:size-4">{icon}</span> : null}
      </div>
      <div className="mt-1 font-serif text-[26px] font-semibold leading-none text-heading">{value}</div>
      {hint ? <div className="mt-1.5 text-[12px] text-muted">{hint}</div> : null}
    </div>
  );
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded border border-line bg-card-muted px-1.5 py-px font-sans text-[11px] text-muted">{children}</kbd>;
}

export function Section({ title, action, children, className }: { title: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={className}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-[19px] font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
