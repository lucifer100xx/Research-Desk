import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BookOpenCheck, CheckCircle2, Download, GitCompareArrows } from "lucide-react";
import { getWorkspaceContext, isUuid, getDict } from "@/server/session";
import { getPeopleMap } from "@/server/queries";
import { canEdit, canManage, canParticipate } from "@/lib/permissions";
import { LIT_FIELDS, MATRIX_FIELDS, RELEVANCE, customValue } from "@/lib/literature";
import { SCREENING } from "@/lib/constants";
import { formatAuthors, type Author } from "@/lib/normalize";
import { cn, displayName } from "@/lib/utils";
import { PageHeader, EmptyState, Stat } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { AddPapersButton } from "@/components/literature/add-papers-dialog";
import { ColumnsButton } from "@/components/literature/columns-dialog";
import { ScreeningButtons } from "@/components/literature/screening-buttons";
import { GapTracker } from "@/components/literature/gap-tracker";

export const metadata: Metadata = { title: "Literature Review" };

const VIEWS = [
  { value: "matrix", label: "Matrix" },
  { value: "screening", label: "Screening" },
  { value: "compare", label: "Compare" },
  { value: "gaps", label: "Research gaps" },
] as const;
type View = (typeof VIEWS)[number]["value"];

type SP = { view?: string; review?: string; show?: string; ids?: string | string[] };

export default async function LiteraturePage({ params, searchParams }: { params: Promise<{ workspaceId: string }>; searchParams: Promise<SP> }) {
  const { workspaceId } = await params;
  const t = await getDict();
  const sp = await searchParams;
  const base = `/w/${workspaceId}`;
  if (isUuid(sp.review)) redirect(`${base}/literature/${sp.review}`);
  const view: View = VIEWS.some((v) => v.value === sp.view) ? (sp.view as View) : "matrix";
  const { supabase, user, role, workspace } = await getWorkspaceContext(workspaceId);

  const [{ data: entries }, { data: columns }, { data: resources }, { data: gaps }, { data: questions }, people] = await Promise.all([
    supabase
      .from("literature_reviews")
      .select("*, resource:resources(id, title, authors, year, type, deleted_at)")
      .eq("workspace_id", workspaceId)
      .order("created_at"),
    supabase.from("literature_columns").select("id, label").eq("workspace_id", workspaceId).order("position"),
    supabase.from("resources").select("id, title, authors, year, type").eq("workspace_id", workspaceId).is("deleted_at", null).order("created_at", { ascending: false }).limit(1000),
    supabase.from("research_gaps").select("*").eq("workspace_id", workspaceId).order("created_at", { ascending: false }),
    supabase.from("research_questions").select("id, question").eq("workspace_id", workspaceId).order("position"),
    getPeopleMap(workspaceId),
  ]);

  const all = (entries ?? []).filter((e) => e.resource && !e.resource.deleted_at);
  const inReview = new Set(all.map((e) => e.resource_id));
  const candidates = (resources ?? [])
    .filter((r) => !inReview.has(r.id))
    .map((r) => ({ id: r.id, title: r.title, year: r.year, type: r.type, authors: formatAuthors(Array.isArray(r.authors) ? (r.authors as Author[]) : [], 2) }));
  const writable = canEdit(role) && !workspace.archived_at;
  const count = (s: string) => all.filter((e) => e.screening_status === s).length;
  const cols = columns ?? [];
  const authorsOf = (e: (typeof all)[number]) => formatAuthors(Array.isArray(e.resource!.authors) ? (e.resource!.authors as Author[]) : [], 2);
  const link = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams();
    const merged: Record<string, string | null> = { view: view === "matrix" ? null : view, show: sp.show ?? null, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) next.set(k, v);
    return `${base}/literature${next.size ? `?${next}` : ""}`;
  };

  return (
    <div>
      <PageHeader
        title={t.pages.literature.title}
        description={t.pages.literature.description}
        actions={
          <>
            {all.length ? (
              <Button asChild variant="secondary"><a href={`${base}/literature/export`} download><Download /> Export CSV</a></Button>
            ) : null}
            {writable ? <ColumnsButton workspaceId={workspaceId} columns={cols} /> : null}
            {writable ? <AddPapersButton workspaceId={workspaceId} candidates={candidates} /> : null}
          </>
        }
      />

      <nav className="scrollbar-thin -mx-1 mb-5 flex gap-1 overflow-x-auto border-b border-line px-1" aria-label="Literature views">
        {VIEWS.map((v) => (
          <Link key={v.value} href={link({ view: v.value === "matrix" ? null : v.value, show: null })} aria-current={view === v.value ? "page" : undefined}
            className={cn("-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-[13.5px]", view === v.value ? "border-primary font-medium text-heading" : "border-transparent text-muted hover:text-ink")}>
            {v.label}
            {v.value === "screening" && count("pending") ? <span className="ml-1.5 rounded-full bg-peach px-1.5 text-[11px] text-peach-ink">{count("pending")}</span> : null}
          </Link>
        ))}
      </nav>

      {view === "gaps" ? (
        <GapTracker
          workspaceId={workspaceId}
          gaps={(gaps ?? []).map((g) => ({ ...g, status: g.status as "open" | "addressed" | "dismissed", author: displayName(g.created_by ? people.get(g.created_by) : undefined) }))}
          questions={questions ?? []}
          sources={all.map((e) => ({ id: e.resource!.id, title: e.resource!.title }))}
          canWrite={canParticipate(role) && !workspace.archived_at}
          canManage={canManage(role)}
          userId={user.id}
        />
      ) : all.length === 0 ? (
        <EmptyState
          icon={<BookOpenCheck />}
          title="The review is empty"
          description="Add sources from your library. Each one starts in screening, where you decide whether it belongs in the review and record why if it doesn't."
          action={writable ? <AddPapersButton workspaceId={workspaceId} candidates={candidates} /> : null}
        />
      ) : view === "screening" ? (
        <Screening />
      ) : view === "compare" ? (
        <Compare />
      ) : (
        <Matrix />
      )}
    </div>
  );

  function Matrix() {
    const show = sp.show === "all" || sp.show === "included" ? sp.show : "active";
    const rows = all.filter((e) => (show === "all" ? true : show === "included" ? e.screening_status === "included" : e.screening_status !== "excluded"));
    const fields = LIT_FIELDS.filter((f) => MATRIX_FIELDS.includes(f.key));
    return (
      <div>
        <div className="mb-3 flex flex-wrap items-center gap-1 text-[13px]" role="group" aria-label="Rows">
          {[
            { v: "active", l: "Not excluded" },
            { v: "included", l: "Included only" },
            { v: "all", l: "Everything" },
          ].map((o) => (
            <Link key={o.v} href={link({ show: o.v === "active" ? null : o.v })} aria-current={show === o.v ? "true" : undefined}
              className={cn("rounded-md px-2.5 py-1", show === o.v ? "bg-card font-medium text-heading ring-1 ring-line" : "text-muted hover:text-ink")}>
              {o.l}
            </Link>
          ))}
          <span className="ml-auto text-muted">{rows.length} source{rows.length === 1 ? "" : "s"}</span>
        </div>
        {rows.length === 0 ? (
          <p className="py-10 text-center text-[13.5px] text-muted">Nothing here yet. Include sources in <Link href={link({ view: "screening", show: null })} className="text-primary hover:underline">Screening</Link>.</p>
        ) : (
          <>
            {/* Mobile: one card per source */}
            <ul className="space-y-3 md:hidden">
              {rows.map((e) => (
                <li key={e.id}>
                  <Link href={`${base}/literature/${e.id}`} className="block rounded-xl border border-line bg-card p-4 shadow-soft">
                    <div className="flex flex-wrap gap-1.5">
                      <Badge tone={SCREENING[e.screening_status].tone}>{SCREENING[e.screening_status].label}</Badge>
                      {e.approved_at ? <Badge tone="sage">Approved</Badge> : null}
                    </div>
                    <h3 className="mt-2 font-serif text-[15.5px] font-semibold text-heading">{e.resource!.title}</h3>
                    <p className="text-[12px] text-muted">{[authorsOf(e), e.resource!.year].filter(Boolean).join(", ")}</p>
                    <dl className="mt-2 space-y-1.5 text-[13px]">
                      {fields.slice(0, 4).map((f) => (e[f.key] ? <div key={f.key}><dt className="inline font-medium text-heading">{f.label}: </dt><dd className="inline">{e[f.key]}</dd></div> : null))}
                    </dl>
                  </Link>
                </li>
              ))}
            </ul>
            {/* Desktop: the matrix */}
            <div className="scrollbar-thin hidden overflow-x-auto rounded-xl border border-line bg-card shadow-soft md:block">
              <table className="w-full min-w-[960px] border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-line bg-card-muted text-[12px] uppercase tracking-wide text-muted">
                    <th scope="col" className="sticky left-0 z-10 w-64 min-w-64 bg-card-muted px-3 py-2.5 font-medium">Source</th>
                    {fields.map((f) => <th key={f.key} scope="col" className="min-w-44 px-3 py-2.5 font-medium">{f.label}</th>)}
                    {cols.map((c) => <th key={c.id} scope="col" className="min-w-36 px-3 py-2.5 font-medium">{c.label}</th>)}
                    <th scope="col" className="min-w-28 px-3 py-2.5 font-medium">Relevance</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((e) => (
                    <tr key={e.id} className="group border-b border-line align-top last:border-0 hover:bg-bg">
                      <th scope="row" className="sticky left-0 z-10 bg-card px-3 py-3 font-normal group-hover:bg-bg">
                        <Link href={`${base}/literature/${e.id}`} className="font-serif text-[14px] font-semibold leading-snug text-heading hover:text-primary">{e.resource!.title}</Link>
                        <p className="mt-0.5 text-[12px] text-muted">{[authorsOf(e), e.resource!.year].filter(Boolean).join(", ")}</p>
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {e.screening_status !== "included" ? <Badge tone={SCREENING[e.screening_status].tone}>{SCREENING[e.screening_status].label}</Badge> : null}
                          {e.approved_at ? <Badge tone="sage"><CheckCircle2 className="size-3" /> Approved</Badge> : null}
                        </div>
                      </th>
                      {fields.map((f) => (
                        <td key={f.key} className="px-3 py-3"><p className="line-clamp-4">{e[f.key] || <span className="text-muted/70">—</span>}</p></td>
                      ))}
                      {cols.map((c) => (
                        <td key={c.id} className="px-3 py-3"><p className="line-clamp-4">{customValue(e.custom, c.id) || <span className="text-muted/70">—</span>}</p></td>
                      ))}
                      <td className="px-3 py-3">{e.relevance ? <Badge tone={RELEVANCE[e.relevance as keyof typeof RELEVANCE].tone}>{RELEVANCE[e.relevance as keyof typeof RELEVANCE].short}</Badge> : <span className="text-muted/70">—</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-[12px] text-muted">Open a source to see and edit every field: research questions, dataset, metrics, strengths, weaknesses and supporting pages.</p>
          </>
        )}
      </div>
    );
  }

  function Screening() {
    const reasons = new Map<string, number>();
    for (const e of all) if (e.screening_status === "excluded" && e.exclusion_reason) reasons.set(e.exclusion_reason, (reasons.get(e.exclusion_reason) ?? 0) + 1);
    const groups = (["pending", "included", "excluded"] as const).map((s) => ({ s, items: all.filter((e) => e.screening_status === s) }));
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="In the review" value={all.length} />
          <Stat label="Waiting for screening" value={count("pending")} />
          <Stat label="Included" value={count("included")} />
          <Stat label="Excluded" value={count("excluded")} />
        </div>
        {reasons.size ? (
          <Card className="p-4">
            <h2 className="text-[15px] font-semibold">Why sources were excluded</h2>
            <ul className="mt-2 space-y-1 text-[13px]">
              {[...reasons.entries()].sort((a, b) => b[1] - a[1]).map(([r, n]) => (
                <li key={r} className="flex justify-between gap-4"><span>{r}</span><span className="tabular-nums text-muted">{n}</span></li>
              ))}
            </ul>
          </Card>
        ) : null}
        {groups.map(({ s, items }) =>
          items.length ? (
            <section key={s} aria-labelledby={`scr-${s}`}>
              <h2 id={`scr-${s}`} className="mb-2 text-[13px] font-medium uppercase tracking-wide text-muted">{SCREENING[s].label} · {items.length}</h2>
              <ul className="divide-y divide-line rounded-xl border border-line bg-card shadow-soft">
                {items.map((e) => (
                  <li key={e.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <Link href={`${base}/literature/${e.id}`} className="font-medium text-heading hover:text-primary">{e.resource!.title}</Link>
                      <p className="text-[12px] text-muted">{[authorsOf(e), e.resource!.year].filter(Boolean).join(", ")}</p>
                      {e.exclusion_reason ? <p className="mt-1 text-[12.5px] text-danger">Excluded: {e.exclusion_reason}</p> : null}
                    </div>
                    {writable ? <ScreeningButtons workspaceId={workspaceId} entryId={e.id} status={e.screening_status} title={e.resource!.title} /> : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null,
        )}
      </div>
    );
  }

  function Compare() {
    const raw = Array.isArray(sp.ids) ? sp.ids : (sp.ids ?? "").split(",");
    const ids = raw.filter(isUuid).slice(0, 4);
    const pickable = all.filter((e) => e.screening_status !== "excluded");
    const chosen = ids.map((id) => all.find((e) => e.id === id)).filter((e): e is (typeof all)[number] => !!e);
    if (pickable.length < 2) {
      return <p className="py-10 text-center text-[13.5px] text-muted">Comparing needs at least two sources that haven't been excluded.</p>;
    }
    return (
      <div className="space-y-5">
        <form action={`${base}/literature`} className="rounded-xl border border-line bg-card p-4 shadow-soft">
          <input type="hidden" name="view" value="compare" />
          <fieldset>
            <legend className="text-[14px] font-semibold text-heading">Pick two to four sources</legend>
            <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
              {pickable.map((e) => (
                <label key={e.id} className="flex items-start gap-2 rounded-md px-1.5 py-1 text-[13px] hover:bg-card-muted">
                  <input type="checkbox" name="ids" value={e.id} defaultChecked={ids.includes(e.id)} className="mt-0.5 size-4 accent-[var(--primary)]" />
                  <span>{e.resource!.title}<span className="text-muted">{e.resource!.year ? `, ${e.resource!.year}` : ""}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
          <Button type="submit" size="sm" className="mt-3"><GitCompareArrows /> Compare</Button>
        </form>
        {chosen.length >= 2 ? (
          <div className="scrollbar-thin overflow-x-auto rounded-xl border border-line bg-card shadow-soft">
            <table className="w-full border-collapse text-left text-[13px]" style={{ minWidth: 200 + chosen.length * 240 }}>
              <thead>
                <tr className="border-b border-line bg-card-muted">
                  <th scope="col" className="sticky left-0 z-10 w-40 bg-card-muted px-3 py-2.5 text-[12px] font-medium uppercase tracking-wide text-muted">Field</th>
                  {chosen.map((e) => (
                    <th key={e.id} scope="col" className="px-3 py-2.5 align-top">
                      <Link href={`${base}/literature/${e.id}`} className="font-serif text-[14px] font-semibold text-heading hover:text-primary">{e.resource!.title}</Link>
                      <p className="text-[12px] font-normal text-muted">{[authorsOf(e), e.resource!.year].filter(Boolean).join(", ")}</p>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...LIT_FIELDS.map((f) => ({ k: f.key as string, label: f.label, get: (e: (typeof all)[number]) => e[f.key] })),
                  ...cols.map((c) => ({ k: c.id, label: c.label, get: (e: (typeof all)[number]) => customValue(e.custom, c.id) })),
                  { k: "relevance", label: "Relevance", get: (e: (typeof all)[number]) => (e.relevance ? RELEVANCE[e.relevance as keyof typeof RELEVANCE].short : "") }]
                  .filter((row) => chosen.some((e) => row.get(e)))
                  .map((row) => (
                    <tr key={row.k} className="border-b border-line align-top last:border-0">
                      <th scope="row" className="sticky left-0 z-10 bg-card px-3 py-3 text-[12.5px] font-medium text-heading">{row.label}</th>
                      {chosen.map((e) => <td key={e.id} className="whitespace-pre-wrap px-3 py-3">{row.get(e) || <span className="text-muted/70">Not recorded</span>}</td>)}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        ) : ids.length ? (
          <p className="text-[13.5px] text-muted">Pick at least two sources to compare.</p>
        ) : null}
      </div>
    );
  }
}
