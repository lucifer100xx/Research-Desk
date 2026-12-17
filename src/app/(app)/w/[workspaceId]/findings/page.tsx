import type { Metadata } from "next";
import Link from "next/link";
import { FileText, Lightbulb, Plus, Search } from "lucide-react";
import { getWorkspaceContext, isUuid } from "@/server/session";
import { getPeopleMap } from "@/server/queries";
import { canEdit } from "@/lib/permissions";
import { CONFIDENCE } from "@/lib/constants";
import { cn, displayName, timeAgo } from "@/lib/utils";
import { PageHeader, EmptyState, Stat } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { FindingStatusBadge } from "@/components/ui/status";

export const metadata: Metadata = { title: "Research Findings" };

const SCOPES = [
  { value: "all", label: "All" },
  { value: "verified", label: "Verified" },
  { value: "review", label: "In review" },
  { value: "changes", label: "Needs changes" },
  { value: "draft", label: "Drafts" },
  { value: "rejected", label: "Rejected" },
  { value: "mine", label: "Mine" },
] as const;

export default async function FindingsPage({ params, searchParams }: { params: Promise<{ workspaceId: string }>; searchParams: Promise<{ scope?: string; q?: string; question?: string }> }) {
  const { workspaceId } = await params;
  const sp = await searchParams;
  const { supabase, user, role, workspace } = await getWorkspaceContext(workspaceId);
  const scope = SCOPES.some((s) => s.value === sp.scope) ? sp.scope! : "all";
  const q = (sp.q ?? "").trim().slice(0, 100);
  const question = isUuid(sp.question) ? sp.question : null;

  let query = supabase
    .from("findings")
    .select("id, title, body, category, confidence, status, contributor_id, updated_at, verified_at, sources:finding_sources(id, kind), questions:finding_questions(question_id)")
    .eq("workspace_id", workspaceId)
    .order("updated_at", { ascending: false })
    .limit(300);
  if (scope === "verified") query = query.eq("status", "verified");
  if (scope === "review") query = query.in("status", ["submitted", "in_review"]);
  if (scope === "changes") query = query.eq("status", "changes_requested");
  if (scope === "draft") query = query.eq("status", "draft");
  if (scope === "rejected") query = query.eq("status", "rejected");
  if (scope === "mine") query = query.eq("contributor_id", user.id);
  if (q.length >= 2) query = query.textSearch("search", q.split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}]/gu, "")).filter(Boolean).map((w) => `${w}:*`).join(" & "), { config: "simple" });
  if (question) {
    const { data: ids } = await supabase.from("finding_questions").select("finding_id").eq("question_id", question).eq("workspace_id", workspaceId);
    query = query.in("id", (ids ?? []).map((i) => i.finding_id).concat(["00000000-0000-0000-0000-000000000000"]));
  }

  const [{ data: findings }, { data: counts }, { data: questions }, people] = await Promise.all([
    query,
    supabase.from("findings").select("status").eq("workspace_id", workspaceId),
    supabase.from("research_questions").select("id, question").eq("workspace_id", workspaceId).order("position"),
    getPeopleMap(workspaceId),
  ]);
  const tally = (s: string[]) => (counts ?? []).filter((c) => s.includes(c.status)).length;
  const writable = canEdit(role) && !workspace.archived_at;
  const base = `/w/${workspaceId}`;
  const link = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams();
    const merged = { scope: scope === "all" ? null : scope, q: q || null, question, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) next.set(k, v);
    return `${base}/findings${next.size ? `?${next}` : ""}`;
  };
  const filtered = scope !== "all" || !!q || !!question;

  return (
    <div>
      <PageHeader
        title="Research Findings"
        description="Claims backed by sources. A finding counts as verified only after a reviewer has checked its evidence."
        actions={writable ? <Button asChild><Link href={`${base}/findings/new`}><Plus /> New finding</Link></Button> : null}
      />

      {counts?.length ? (
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Total findings" value={counts.length} />
          <Stat label="Verified" value={tally(["verified"])} />
          <Stat label="Waiting for review" value={tally(["submitted", "in_review"])} />
          <Stat label="Need changes" value={tally(["changes_requested"])} />
        </div>
      ) : null}

      <div className="mb-5 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <nav className="scrollbar-thin -mx-1 flex gap-1 overflow-x-auto px-1" aria-label="Finding filters">
          {SCOPES.map((s) => (
            <Link key={s.value} href={link({ scope: s.value === "all" ? null : s.value })} aria-current={scope === s.value ? "page" : undefined}
              className={cn("whitespace-nowrap rounded-md px-3 py-1.5 text-[13px]", scope === s.value ? "bg-card font-medium text-heading shadow-sm ring-1 ring-line" : "text-muted hover:text-ink")}>
              {s.label}
            </Link>
          ))}
        </nav>
        <form className="flex gap-2" action={`${base}/findings`}>
          {scope !== "all" ? <input type="hidden" name="scope" value={scope} /> : null}
          {questions?.length ? (
            <select name="question" defaultValue={question ?? ""} aria-label="Research question" className="max-w-44 rounded-lg border border-line bg-card px-2.5 text-[13.5px]">
              <option value="">All questions</option>
              {questions.map((rq, i) => <option key={rq.id} value={rq.id}>RQ{i + 1}: {rq.question.slice(0, 60)}</option>)}
            </select>
          ) : null}
          <label className="relative flex-1 xl:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input name="q" defaultValue={q} placeholder="Search findings" aria-label="Search findings" className="h-10 w-full rounded-lg border border-line bg-card pl-9 pr-3 text-[14px] focus:border-primary focus:outline-none" />
          </label>
          <Button type="submit" variant="secondary">Search</Button>
        </form>
      </div>

      {!findings?.length ? (
        filtered ? (
          <p className="py-10 text-center text-[13.5px] text-muted">No findings match.</p>
        ) : (
          <EmptyState
            icon={<Lightbulb />}
            title="No findings yet"
            description="When the evidence points somewhere, write it down as a finding and link the sources that support it. A reviewer then checks it before it counts as verified."
            action={writable ? <Button asChild><Link href={`${base}/findings/new`}><Plus /> Record a finding</Link></Button> : null}
          />
        )
      ) : (
        <ul className="space-y-3">
          {findings.map((f) => {
            const who = f.contributor_id ? people.get(f.contributor_id) : undefined;
            const supporting = f.sources.filter((s) => s.kind === "supporting").length;
            const contradicting = f.sources.length - supporting;
            const rqNums = (questions ?? []).flatMap((rq, i) => (f.questions.some((x) => x.question_id === rq.id) ? [`RQ${i + 1}`] : []));
            return (
              <li key={f.id}>
                <Link href={`${base}/findings/${f.id}`} className="block rounded-xl border border-line bg-card p-4 shadow-soft hover:border-line-strong sm:p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <FindingStatusBadge status={f.status} />
                    <Badge tone={CONFIDENCE[f.confidence].tone}>{CONFIDENCE[f.confidence].label}</Badge>
                    {f.category ? <span className="text-[12px] text-muted">{f.category}</span> : null}
                    {rqNums.map((n) => <span key={n} className="rounded bg-lavender/60 px-1.5 py-0.5 text-[11px] font-medium text-heading">{n}</span>)}
                  </div>
                  <h2 className="mt-2 font-serif text-[17px] font-semibold leading-snug text-heading">{f.title}</h2>
                  {f.body ? <p className="mt-1 line-clamp-2 text-[13.5px] leading-relaxed text-ink/80">{f.body}</p> : null}
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-muted">
                    <span className="flex items-center gap-1.5"><Avatar id={f.contributor_id} name={displayName(who)} size={18} /> {displayName(who)}</span>
                    <span className={cn("flex items-center gap-1", f.sources.length === 0 && "text-danger")}>
                      <FileText className="size-3.5" />
                      {f.sources.length === 0 ? "No sources yet" : `${supporting} supporting${contradicting ? ` · ${contradicting} contradicting` : ""}`}
                    </span>
                    <span>Updated {timeAgo(f.updated_at)}</span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
