import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Download } from "lucide-react";
import { getProfile, getWorkspaceContext } from "@/server/session";
import { loadReport, parseReportOptions, reportQuery } from "@/server/report";
import { reportTitle } from "@/server/report-markdown";
import { CITATION_STYLES } from "@/lib/citations";
import { WORKSPACE_TYPE_LABEL } from "@/lib/constants";
import { daysAgoIso, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { PrintButton } from "@/components/reports/print-button";

export const metadata: Metadata = { title: "Report preview" };

function H2({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-3 mt-10 border-b border-line pb-1.5 text-[22px] font-semibold break-after-avoid">{children}</h2>;
}
function Empty({ children }: { children: React.ReactNode }) {
  return <p className="italic text-muted">{children}</p>;
}

export default async function ReportPreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { workspaceId } = await params;
  await getWorkspaceContext(workspaceId);
  const options = parseReportOptions(await searchParams);
  const [d, me] = await Promise.all([loadReport(workspaceId, options), getProfile()]);
  const w = d.workspace;
  const has = (s: string) => options.sections.includes(s as never);
  const styleLabel = CITATION_STYLES.find((s) => s.value === options.style)?.label;
  const base = `/w/${workspaceId}`;
  const today = daysAgoIso(0);

  return (
    <div>
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link href={`${base}/reports`} className="inline-flex items-center gap-1.5 text-[13.5px] text-muted hover:text-ink">
          <ArrowLeft className="h-4 w-4" /> Change sections
        </Link>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="secondary">
            <a href={`${base}/reports/docx?${reportQuery(options)}`} download><Download /> Word</a>
          </Button>
          <Button asChild variant="secondary">
            <a href={`${base}/reports/markdown?${reportQuery(options)}`} download><Download /> Markdown</a>
          </Button>
          <PrintButton />
        </div>
      </div>

      <article className="print-page mx-auto max-w-[780px] rounded-[var(--radius-card)] border border-line bg-card px-6 py-10 font-sans text-[14.5px] leading-relaxed text-ink shadow-soft sm:px-12">
        <header className="mb-8">
          <p className="text-[12px] uppercase tracking-[0.14em] text-muted">Research report</p>
          <h1 className="mt-2 text-[30px] font-semibold leading-tight">{reportTitle(d)}</h1>
          <p className="mt-3 text-[13px] text-muted">
            Generated {formatDate(today)} by {me?.full_name || me?.email || "a workspace member"} from the ResearchDesk workspace &ldquo;{w.name}&rdquo;.{" "}
            {options.findings === "verified" ? "Only findings a reviewer has verified are included." : "Findings at every stage are included and labelled with their review status."}
          </p>
        </header>

        {has("overview") ? (
          <section>
            <H2>Overview</H2>
            <dl className="mb-4 grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1 text-[13.5px]">
              {[
                ["Type", WORKSPACE_TYPE_LABEL[w.type]],
                ["Institution", w.institution],
                ["Supervisor", w.supervisor_name],
                ["Started", w.start_date ? formatDate(w.start_date) : null],
                ["Deadline", w.deadline ? formatDate(w.deadline) : null],
              ]
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-muted">{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
            </dl>
            {w.description ? <p className="whitespace-pre-line">{w.description}</p> : null}
            {w.objectives ? (
              <>
                <h3 className="mb-1 mt-5 text-[16px] font-semibold">Objectives</h3>
                <p className="whitespace-pre-line">{w.objectives}</p>
              </>
            ) : null}
            {!w.description && !w.objectives ? <Empty>No description or objectives recorded. Add them in workspace settings.</Empty> : null}
          </section>
        ) : null}

        {has("questions") ? (
          <section>
            <H2>Research questions</H2>
            {d.questions.length ? (
              <ol className="list-decimal space-y-1 pl-6">
                {d.questions.map((q) => <li key={q.id}>{q.question}</li>)}
              </ol>
            ) : <Empty>No research questions recorded.</Empty>}
          </section>
        ) : null}

        {has("findings") ? (
          <section>
            <H2>Findings</H2>
            {d.findings.length ? (
              <div className="space-y-7">
                {d.findings.map((f, i) => (
                  <div key={f.id} className="break-inside-avoid">
                    <h3 className="text-[17px] font-semibold">{i + 1}. {f.title}</h3>
                    <p className="mt-0.5 text-[12.5px] text-muted">
                      {[options.findings === "all" ? f.statusLabel : null, f.confidenceLabel, f.questions.length ? `Answers RQ${f.questions.join(", RQ")}` : null].filter(Boolean).join(" · ")}
                    </p>
                    {f.body ? <p className="mt-2 whitespace-pre-line">{f.body}</p> : null}
                    {([["Supporting evidence", f.supporting], ["Contradicting evidence", f.contradicting]] as const).map(([label, list]) =>
                      list.length ? (
                        <div key={label} className="mt-3">
                          <p className="text-[13px] font-semibold text-heading">{label}</p>
                          <ul className="mt-1 space-y-2 pl-4">
                            {list.map((s, k) => (
                              <li key={k} className="list-disc text-[13.5px]">
                                {s.label}
                                {s.citation ? <span className="text-muted"> {s.citation}</span> : null}
                                {s.page_ref || s.section ? <span className="text-muted"> ({[s.page_ref ? `p. ${s.page_ref}` : null, s.section].filter(Boolean).join(", ")})</span> : null}
                                {s.quote ? <blockquote className="mt-1 border-l-2 border-peach pl-3 italic text-ink/85">{s.quote}</blockquote> : null}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null,
                    )}
                    {f.contradictory_evidence ? (
                      <div className="mt-3">
                        <p className="text-[13px] font-semibold text-heading">Notes on conflicting evidence</p>
                        <p className="whitespace-pre-line text-[13.5px]">{f.contradictory_evidence}</p>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : (
              <Empty>{options.findings === "verified" ? "No verified findings yet." : "No findings yet."}</Empty>
            )}
          </section>
        ) : null}

        {has("literature") ? (
          <section>
            <H2>Literature review</H2>
            {d.literature.length ? (
              <>
                <p className="mb-3 text-[13.5px]">{d.literature.length} included paper{d.literature.length === 1 ? "" : "s"}.</p>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-[12.5px]">
                    <thead>
                      <tr className="border-b border-line-strong">
                        {["Paper", d.methodLabel, "Sample", "Main findings", "Limitations"].map((h) => <th key={h} scope="col" className="py-2 pr-3 align-bottom font-semibold text-heading">{h}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {d.literature.map((l) => (
                        <tr key={l.id} className="break-inside-avoid border-b border-line align-top">
                          <td className="py-2 pr-3"><span className="font-medium">{l.title}</span>{l.citation ? <span className="text-muted"> {l.citation}</span> : l.year ? <span className="text-muted"> ({l.year})</span> : null}</td>
                          <td className="py-2 pr-3">{l.methodology || "—"}</td>
                          <td className="py-2 pr-3">{l.sample || "—"}</td>
                          <td className="py-2 pr-3">{l.findings || "—"}</td>
                          <td className="py-2 pr-3">{l.limitations || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : <Empty>No papers have been included in the review yet.</Empty>}
          </section>
        ) : null}

        {has("gaps") ? (
          <section>
            <H2>Research gaps</H2>
            {d.gaps.length ? (
              <ul className="list-disc space-y-1.5 pl-6">
                {d.gaps.map((g) => (
                  <li key={g.id}>
                    <span className="font-medium">{g.title}</span>
                    {g.status === "addressed" ? <span className="text-muted"> (addressed)</span> : null}
                    {g.description ? <span>: {g.description}</span> : null}
                  </li>
                ))}
              </ul>
            ) : <Empty>No research gaps recorded.</Empty>}
          </section>
        ) : null}

        {has("progress") ? (
          <section>
            <H2>Progress</H2>
            {d.progress?.value != null ? (
              <p>{d.progress.value}% complete, {d.progress.method === "milestones" ? "weighted by milestone" : "by completed tasks"}.</p>
            ) : <Empty>Progress isn&apos;t measurable yet: there are no tasks or completed milestones.</Empty>}
            {d.milestones.length ? (
              <table className="mt-3 w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-line-strong">
                    <th scope="col" className="py-1.5 pr-3 font-semibold text-heading">Milestone</th>
                    <th scope="col" className="py-1.5 pr-3 font-semibold text-heading">Due</th>
                    <th scope="col" className="py-1.5 font-semibold text-heading">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {d.milestones.map((m) => (
                    <tr key={m.id} className="border-b border-line">
                      <td className="py-1.5 pr-3">{m.title}</td>
                      <td className="py-1.5 pr-3">{m.due_date ? formatDate(m.due_date) : "—"}</td>
                      <td className="py-1.5">{m.completed_at ? `Done ${formatDate(m.completed_at)}` : "Open"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </section>
        ) : null}

        {has("team") ? (
          <section>
            <H2>Team contributions</H2>
            <p className="mb-3 text-[13px] text-muted">Counts of recorded activity. They show who did what, not how much each piece of work was worth.</p>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[12.5px]">
                <thead>
                  <tr className="border-b border-line-strong">
                    {["Member", "Role", "Sources", "Notes", "Findings (verified)", "Reviews", "Tasks done"].map((h) => <th key={h} scope="col" className="py-1.5 pr-3 font-semibold text-heading">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {d.team.map((m) => (
                    <tr key={m.user_id} className="border-b border-line">
                      <td className="py-1.5 pr-3">{m.full_name || m.email?.split("@")[0] || "Member"}</td>
                      <td className="py-1.5 pr-3 capitalize">{m.role.replace("_", " ")}</td>
                      <td className="py-1.5 pr-3">{m.resources_collected}</td>
                      <td className="py-1.5 pr-3">{m.notes_created}</td>
                      <td className="py-1.5 pr-3">{m.findings_submitted} ({m.findings_verified})</td>
                      <td className="py-1.5 pr-3">{m.reviews_completed}</td>
                      <td className="py-1.5">{m.tasks_completed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        {has("references") ? (
          <section>
            <H2>References</H2>
            <p className="mb-3 text-[12.5px] text-muted">{styleLabel}. Built only from the metadata stored for each source.</p>
            {d.references.length ? (
              <ul className="space-y-2 text-[13.5px]">
                {d.references.map((r, i) => <li key={i} className="pl-6 -indent-6">{r}</li>)}
              </ul>
            ) : <Empty>No sources are cited by the sections above.</Empty>}
            {d.unverifiedSources ? (
              <p className="mt-3 text-[12.5px] text-muted">
                {d.unverifiedSources} of these sources {d.unverifiedSources === 1 ? "has" : "have"} not been verified by a reviewer.
              </p>
            ) : null}
          </section>
        ) : null}
      </article>
    </div>
  );
}
