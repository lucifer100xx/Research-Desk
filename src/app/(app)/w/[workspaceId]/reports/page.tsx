import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpenText, Braces, FileSpreadsheet, FileText, Lightbulb, ListChecks, Quote } from "lucide-react";
import { getWorkspaceContext } from "@/server/session";
import { canManage } from "@/lib/permissions";
import { REPORT_SECTIONS } from "@/server/report";
import { CITATION_STYLES } from "@/lib/citations";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";

export const metadata: Metadata = { title: "Reports & Export" };

export default async function ReportsPage({ params }: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await params;
  const { supabase, workspace, role } = await getWorkspaceContext(workspaceId);
  const base = `/w/${workspaceId}`;
  const count = (q: PromiseLike<{ count: number | null }>) => q.then((r) => r.count ?? 0);
  const [verified, allFindings, included, gaps, sources, tasks] = await Promise.all([
    count(supabase.from("findings").select("id", { count: "exact", head: true }).eq("workspace_id", workspaceId).eq("status", "verified")),
    count(supabase.from("findings").select("id", { count: "exact", head: true }).eq("workspace_id", workspaceId)),
    count(supabase.from("literature_reviews").select("id", { count: "exact", head: true }).eq("workspace_id", workspaceId).eq("screening_status", "included")),
    count(supabase.from("research_gaps").select("id", { count: "exact", head: true }).eq("workspace_id", workspaceId).eq("status", "open")),
    count(supabase.from("resources").select("id", { count: "exact", head: true }).eq("workspace_id", workspaceId).is("deleted_at", null)),
    count(supabase.from("tasks").select("id", { count: "exact", head: true }).eq("workspace_id", workspaceId)),
  ]);

  const exportsList = [
    { href: `${base}/literature/export`, icon: BookOpenText, title: "Literature matrix", detail: `Every screened paper (${included} included) with all matrix columns`, format: "CSV" },
    { href: `${base}/reports/export/findings.csv`, icon: Lightbulb, title: "Findings", detail: `${allFindings} findings with status and evidence`, format: "CSV" },
    { href: `${base}/reports/export/tasks.csv`, icon: ListChecks, title: "Tasks", detail: `${tasks} tasks with assignees and dates`, format: "CSV" },
    { href: `${base}/library/export`, icon: FileSpreadsheet, title: "Library", detail: `${sources} sources with metadata`, format: "CSV" },
    { href: `${base}/citations`, icon: Quote, title: "Bibliography", detail: "Pick a style, then copy or download", format: "Text, BibTeX, RIS", page: true },
  ];

  return (
    <div>
      <PageHeader
        title="Reports & Export"
        description="Assemble a report from what the team has recorded, or take the raw data with you."
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card>
          <CardHeader title="Report builder" description="Choose what goes in. The report only contains what's in this workspace: empty sections say so rather than filling the gap." />
          <CardBody>
            <form action={`${base}/reports/preview`} method="get" className="space-y-5">
              <div>
                <label htmlFor="rp-title" className="mb-1.5 block text-[13px] font-medium text-heading">Title</label>
                <Input id="rp-title" name="title" placeholder={`${workspace.name}: research report`} maxLength={200} />
              </div>

              <fieldset>
                <legend className="mb-2 text-[13px] font-medium text-heading">Sections</legend>
                <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
                  {REPORT_SECTIONS.map((s) => (
                    <label key={s.value} className="flex cursor-pointer items-start gap-2.5">
                      <input type="checkbox" name="s" value={s.value} defaultChecked className="mt-1 h-4 w-4 accent-[var(--primary)]" />
                      <span>
                        <span className="block text-[14px] text-ink">{s.label}</span>
                        {"hint" in s ? <span className="block text-[12px] text-muted">{s.hint}</span> : null}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className="grid gap-4 sm:grid-cols-2">
                <fieldset>
                  <legend className="mb-2 text-[13px] font-medium text-heading">Which findings</legend>
                  <label className="flex items-start gap-2.5 text-[14px]">
                    <input type="radio" name="findings" value="verified" defaultChecked className="mt-1 accent-[var(--primary)]" />
                    <span>Verified only <span className="text-muted">({verified})</span></span>
                  </label>
                  <label className="mt-1.5 flex items-start gap-2.5 text-[14px]">
                    <input type="radio" name="findings" value="all" className="mt-1 accent-[var(--primary)]" />
                    <span>All, labelled by status <span className="text-muted">({allFindings})</span></span>
                  </label>
                </fieldset>
                <div>
                  <label htmlFor="rp-style" className="mb-2 block text-[13px] font-medium text-heading">Citation style</label>
                  <Select id="rp-style" name="style" defaultValue="apa">
                    {CITATION_STYLES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </Select>
                </div>
              </div>

              {verified === 0 ? (
                <p className="rounded-lg bg-peach-soft px-3 py-2 text-[13px] text-peach-ink">
                  No findings are verified yet, so a verified-only report will have an empty findings section. Choose &ldquo;All&rdquo; for a working draft.
                </p>
              ) : null}

              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit">Preview report <ArrowRight /></Button>
                <span className="text-[12.5px] text-muted">From the preview you can print to PDF, or download Word or Markdown.</span>
              </div>
            </form>
          </CardBody>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="What you have" />
            <CardBody>
              <dl className="grid grid-cols-2 gap-3 text-[13px]">
                {[
                  ["Verified findings", verified],
                  ["Included papers", included],
                  ["Open gaps", gaps],
                  ["Sources", sources],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-lg bg-card-muted px-3 py-2">
                    <dt className="text-muted">{k}</dt>
                    <dd className="font-serif text-[22px] font-semibold text-heading">{v}</dd>
                  </div>
                ))}
              </dl>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Data exports" description="Spreadsheet-friendly files. Bengali and other scripts open correctly in Excel." />
            <CardBody className="px-2 pt-2">
              <ul>
                {exportsList.map((e) => (
                  <li key={e.title}>
                    <a
                      href={e.href}
                      {...(e.page ? {} : { download: true })}
                      className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-card-muted"
                    >
                      <span className="rounded-lg bg-primary-soft p-1.5 text-primary"><e.icon className="h-4 w-4" aria-hidden="true" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14px] font-medium text-heading">{e.title}</span>
                        <span className="block truncate text-[12.5px] text-muted">{e.detail}</span>
                      </span>
                      <span className="shrink-0 text-[11.5px] font-medium uppercase tracking-wide text-muted">{e.format}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Workspace backup" description="Everything in this workspace as one JSON file: sources, notes, literature, findings, tasks, discussions and review history." />
            <CardBody>
              {canManage(role) ? (
                <>
                  <Button asChild variant="secondary">
                    <a href={`${base}/reports/backup`} download><Braces /> Download backup</a>
                  </Button>
                  <p className="mt-2 text-[12.5px] text-muted">Other members&apos; private notes aren&apos;t included. Uploaded files are listed; download their contents from the library.</p>
                </>
              ) : (
                <p className="text-[13px] text-muted">Only the owner and team leaders can download a full backup.</p>
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      <p className="mt-6 flex items-center gap-1.5 text-[12.5px] text-muted">
        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
        Need just the references? The <Link href={`${base}/citations`} className="text-primary hover:underline">citation manager</Link> exports BibTeX and RIS for Zotero, Mendeley and EndNote.
      </p>
    </div>
  );
}
