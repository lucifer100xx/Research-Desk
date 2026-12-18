import type { Metadata } from "next";
import Link from "next/link";
import { BookOpenText, CheckCircle2, ClipboardCheck, Hourglass, Inbox, Library, Lightbulb, ListChecks } from "lucide-react";
import { requireUser } from "@/server/session";
import { createClient } from "@/lib/supabase/server";
import { loadReviewQueue, type QueueType } from "@/server/review-queue";
import { ROLE_LABEL } from "@/lib/permissions";
import { cn, formatDate, timeAgo } from "@/lib/utils";
import { PageHeader, EmptyState, Section } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { WorkspaceIcon } from "@/components/shell/workspace-icon";

export const metadata: Metadata = { title: "Review queue" };

const TYPE: Record<QueueType, { label: string; icon: typeof Library }> = {
  resource: { label: "Source", icon: Library },
  finding: { label: "Finding", icon: Lightbulb },
  literature_review: { label: "Literature entry", icon: BookOpenText },
  task: { label: "Task", icon: ListChecks },
};
const FILTERS: { value: QueueType | "all"; label: string }[] = [
  { value: "all", label: "Everything" },
  { value: "finding", label: "Findings" },
  { value: "resource", label: "Sources" },
  { value: "literature_review", label: "Literature" },
  { value: "task", label: "Tasks" },
];
const DECISION: Record<string, { label: string; tone: "sage" | "peach" | "danger" | "lavender" | "neutral" }> = {
  approved: { label: "Verified", tone: "sage" },
  changes_requested: { label: "Changes requested", tone: "peach" },
  rejected: { label: "Rejected", tone: "danger" },
  started: { label: "Started review", tone: "lavender" },
  comment: { label: "Commented", tone: "neutral" },
};

export default async function SupervisorPage({ searchParams }: { searchParams: Promise<{ ws?: string; type?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const { workspaces, items, decisions, people } = await loadReviewQueue(user.id);
  const supabase = await createClient();
  const progress = await Promise.all(
    workspaces.map(async (w) => {
      const { data } = await supabase.rpc("workspace_progress", { p_workspace: w.id });
      return [w.id, data?.[0]] as const;
    }),
  );
  const progressBy = new Map(progress);

  const wsFilter = workspaces.some((w) => w.id === sp.ws) ? sp.ws! : null;
  const typeFilter = FILTERS.some((f) => f.value === sp.type) ? (sp.type as QueueType | "all") : "all";
  const shown = items.filter((i) => (!wsFilter || i.workspaceId === wsFilter) && (typeFilter === "all" || i.type === typeFilter));
  const wsName = new Map(workspaces.map((w) => [w.id, w]));
  const href = (patch: { ws?: string | null; type?: string }) => {
    const q = new URLSearchParams();
    const ws = patch.ws === undefined ? wsFilter : patch.ws;
    const type = patch.type ?? typeFilter;
    if (ws) q.set("ws", ws);
    if (type !== "all") q.set("type", type);
    const s = q.toString();
    return `/supervisor${s ? `?${s}` : ""}`;
  };

  if (!workspaces.length) {
    return (
      <main id="main" className="mx-auto w-full max-w-5xl px-4 pb-24 pt-6 sm:px-6">
        <PageHeader title="Review queue" />
        <EmptyState
          icon={<ClipboardCheck />}
          title="Nothing for you to review"
          description="The review queue lists work waiting on you in workspaces where you are a supervisor, team leader or owner. Ask a workspace owner to invite you as a supervisor."
        />
      </main>
    );
  }

  return (
    <main id="main" className="mx-auto w-full max-w-6xl px-4 pb-24 pt-6 sm:px-6">
      <PageHeader
        title="Review queue"
        description="Work waiting on a reviewer, oldest first, across every workspace where you can verify evidence. Open an item to read its sources before you decide."
      />

      <Section title="Your workspaces" className="mb-8">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {workspaces.map((w) => {
            const p = progressBy.get(w.id);
            const waiting = items.filter((i) => i.workspaceId === w.id).length;
            const pct = p ? Math.round(Number(p.progress)) : null;
            return (
              <Card key={w.id} className={cn("p-4", wsFilter === w.id && "border-primary")}>
                <div className="flex items-start gap-3">
                  <WorkspaceIcon icon={w.icon} color={w.color} size={36} />
                  <div className="min-w-0 flex-1">
                    <Link href={`/w/${w.id}`} className="block truncate font-medium text-heading hover:underline">{w.name}</Link>
                    <p className="text-[12.5px] text-muted">{ROLE_LABEL[w.role]}{w.deadline ? ` · due ${formatDate(w.deadline)}` : ""}</p>
                  </div>
                </div>
                <div className="mt-3 flex items-end justify-between gap-3">
                  <Link href={href({ ws: wsFilter === w.id ? null : w.id })} className="text-[13px] text-ink hover:text-primary">
                    <span className="font-serif text-[22px] font-semibold text-heading">{waiting}</span> waiting
                  </Link>
                  {pct !== null ? (
                    <div className="w-28 text-right">
                      <p className="text-[12px] text-muted">{pct}% complete</p>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-card-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${w.name} progress`}>
                        <div className="h-full rounded-full bg-sage" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  ) : null}
                </div>
              </Card>
            );
          })}
        </div>
      </Section>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Section title={<>Waiting for review <span className="font-sans text-[14px] font-normal text-muted">({shown.length})</span></>}>
          <nav aria-label="Filter by type" className="mb-3 flex flex-wrap gap-1.5">
            {FILTERS.map((f) => (
              <Link
                key={f.value}
                href={href({ type: f.value })}
                aria-current={typeFilter === f.value ? "page" : undefined}
                className={cn(
                  "inline-flex h-8 items-center rounded-full border px-3.5 text-[13px] font-medium",
                  typeFilter === f.value ? "border-primary bg-primary text-white" : "border-line bg-card text-ink hover:border-line-strong",
                )}
              >
                {f.label}
              </Link>
            ))}
            {wsFilter ? (
              <Link href={href({ ws: null })} className="inline-flex h-8 items-center rounded-full border border-dashed border-line-strong px-3.5 text-[13px] text-muted hover:text-ink">
                {wsName.get(wsFilter)?.name} ×
              </Link>
            ) : null}
          </nav>

          {shown.length ? (
            <Card>
              <ul className="divide-y divide-line">
                {shown.map((i) => {
                  const T = TYPE[i.type];
                  const ws = wsName.get(i.workspaceId)!;
                  const own = i.contributorId === user.id && !ws.allowSelfReview;
                  return (
                    <li key={`${i.type}-${i.id}`}>
                      <Link href={i.href} className="flex items-start gap-3 px-4 py-3.5 hover:bg-card-muted/60">
                        <span className="mt-0.5 rounded-lg bg-primary-soft p-1.5 text-primary"><T.icon className="h-4 w-4" aria-hidden="true" /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[14.5px] font-medium text-heading">{i.title}</span>
                          <span className="mt-0.5 block text-[12.5px] text-muted">
                            {T.label} · {ws.name}
                            {i.contributorId ? ` · from ${i.contributorId === user.id ? "you" : people.get(i.contributorId) ?? "a former member"}` : ""}
                          </span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-1">
                          {own ? <Badge tone="neutral">Your own work</Badge> : i.started ? <Badge tone="lavender">In review</Badge> : <Badge tone="peach">Waiting</Badge>}
                          <span className="flex items-center gap-1 text-[12px] text-muted"><Hourglass className="h-3 w-3" aria-hidden="true" />{timeAgo(i.waitingSince)}</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Card>
          ) : (
            <EmptyState icon={<Inbox />} title="All caught up" description={items.length ? "Nothing matches these filters." : "Nobody is waiting on a review right now."} />
          )}
          {shown.some((i) => i.contributorId === user.id) ? (
            <p className="mt-2 text-[12.5px] text-muted">Items marked &ldquo;Your own work&rdquo; need a different reviewer unless the workspace owner allows self-review.</p>
          ) : null}
        </Section>

        <Section title="Your recent decisions">
          {decisions.length ? (
            <Card>
              <ul className="divide-y divide-line">
                {decisions.map((d) => {
                  const k = DECISION[d.action] ?? DECISION.comment;
                  return (
                    <li key={d.id} className="px-4 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <Badge tone={k.tone}>{d.action === "approved" ? <CheckCircle2 className="size-3" /> : null}{k.label}</Badge>
                        <span className="text-[12px] text-muted">{timeAgo(d.created_at)}</span>
                      </div>
                      {d.href ? (
                        <Link href={d.href} className="mt-1 block truncate text-[13.5px] text-heading hover:underline">{d.title}</Link>
                      ) : (
                        <p className="mt-1 truncate text-[13.5px] text-muted">{d.title}</p>
                      )}
                      {d.comment ? <p className="mt-0.5 line-clamp-2 text-[12.5px] text-muted">&ldquo;{d.comment}&rdquo;</p> : null}
                    </li>
                  );
                })}
              </ul>
            </Card>
          ) : (
            <p className="text-[13.5px] text-muted">Verifications, change requests and rejections you make show up here.</p>
          )}
        </Section>
      </div>
    </main>
  );
}
