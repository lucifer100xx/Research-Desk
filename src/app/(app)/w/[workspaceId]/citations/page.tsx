import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, Download, Quote, Upload } from "lucide-react";
import { getWorkspaceContext } from "@/server/session";
import { getFolders } from "@/server/queries";
import { CITATION_SCOPES, loadCitable, parseScope } from "@/server/citation-scope";
import { CITATION_STYLES, formatBibliography, formatInText, missingFields, type CitationStyle } from "@/lib/citations";
import { canEdit, canManage } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ReviewStatusBadge } from "@/components/ui/status";
import { CopyButton } from "@/components/ui/copy-button";
import { ImportPanel } from "@/components/citations/import-panel";

export const metadata: Metadata = { title: "Citations" };

type SP = { style?: string; scope?: string; folder?: string; import?: string; missing?: string };

export default async function CitationsPage({ params, searchParams }: { params: Promise<{ workspaceId: string }>; searchParams: Promise<SP> }) {
  const { workspaceId } = await params;
  const sp = await searchParams;
  const { user, role, workspace } = await getWorkspaceContext(workspaceId);
  const style: CitationStyle = CITATION_STYLES.some((s) => s.value === sp.style) ? (sp.style as CitationStyle) : "apa";
  const scope = parseScope(sp.scope);
  const onlyMissing = sp.missing === "1";
  const [all, folders] = await Promise.all([loadCitable(workspaceId, scope, sp.folder), getFolders(workspaceId)]);
  const texts = formatBibliography(all, style);
  const entries = all.map((r, i) => ({ r, text: texts[i], inText: formatInText(r, style), missing: missingFields(r) }));
  const shown = onlyMissing ? entries.filter((e) => e.missing.length) : entries;
  const incomplete = entries.filter((e) => e.missing.length).length;
  const writable = canEdit(role) && !workspace.archived_at;
  const base = `/w/${workspaceId}`;
  const qs = (patch: Record<string, string | null>) => {
    const n = new URLSearchParams();
    const merged: Record<string, string | null> = { style: style === "apa" ? null : style, scope: scope === "all" ? null : scope, folder: sp.folder ?? null, missing: onlyMissing ? "1" : null, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) n.set(k, v);
    return n.size ? `?${n}` : "";
  };
  const exportHref = (format: string) => `${base}/citations/export${qs({ missing: null, format })}`;

  return (
    <div>
      <PageHeader
        title="Citations"
        description="Your bibliography, formatted from the metadata you collected. Nothing is filled in for you, so gaps show up as warnings rather than invented details."
        actions={writable ? <Button asChild variant="secondary"><Link href={`${base}/citations?import=1#import`}><Upload /> Import BibTeX/RIS</Link></Button> : null}
      />

      {writable && sp.import === "1" ? <div className="mb-6"><ImportPanel workspaceId={workspaceId} folders={folders} /></div> : null}

      <form action={`${base}/citations`} className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-line bg-card p-4 shadow-soft">
        <label className="flex flex-col gap-1 text-[12.5px] font-medium text-heading">
          Style
          <select name="style" defaultValue={style} className="h-9 rounded-lg border border-line bg-card px-2.5 text-[13.5px] font-normal">
            {CITATION_STYLES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-[12.5px] font-medium text-heading">
          Sources
          <select name="scope" defaultValue={scope} className="h-9 rounded-lg border border-line bg-card px-2.5 text-[13.5px] font-normal">
            {CITATION_SCOPES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>
        {folders.length ? (
          <label className="flex flex-col gap-1 text-[12.5px] font-medium text-heading">
            Folder
            <select name="folder" defaultValue={sp.folder ?? ""} className="h-9 rounded-lg border border-line bg-card px-2.5 text-[13.5px] font-normal">
              <option value="">All folders</option>
              {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </label>
        ) : null}
        <Button type="submit" variant="secondary">Apply</Button>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {entries.length ? (
            <>
              <span className="flex items-center gap-1 rounded-lg border border-line px-2 text-[12.5px] text-muted">
                Copy all <CopyButton text={entries.map((e) => e.text).join("\n\n")} label="Copy the whole bibliography" />
              </span>
              <Button asChild variant="secondary" size="sm"><a href={exportHref("txt")} download><Download /> Text</a></Button>
              <Button asChild variant="secondary" size="sm"><a href={exportHref("bibtex")} download>BibTeX</a></Button>
              <Button asChild variant="secondary" size="sm"><a href={exportHref("ris")} download>RIS</a></Button>
            </>
          ) : null}
        </div>
      </form>

      {incomplete ? (
        <div className="mb-5 flex flex-wrap items-center gap-2 rounded-xl border border-peach bg-peach-soft px-4 py-3 text-[13.5px] text-peach-ink">
          <AlertTriangle className="size-4 shrink-0" />
          <span className="flex-1">{incomplete} of {entries.length} source{entries.length === 1 ? " is" : "s are"} missing details a reference list needs. Check the original source and fill them in; don&apos;t guess.</span>
          <Link href={`${base}/citations${qs({ missing: onlyMissing ? null : "1" })}`} className="font-medium underline-offset-2 hover:underline">
            {onlyMissing ? "Show all" : "Show only incomplete"}
          </Link>
        </div>
      ) : null}

      {entries.length === 0 ? (
        <EmptyState
          icon={<Quote />}
          title={scope === "all" ? "No sources to cite yet" : "No sources match"}
          description={scope === "all" ? "Add sources to the library, or import a BibTeX/RIS file from your reference manager." : "Try a different selection above."}
          action={writable && scope === "all" ? <Button asChild><Link href={`${base}/citations?import=1#import`}><Upload /> Import references</Link></Button> : null}
        />
      ) : (
        <Card className="p-0">
          <ol className="divide-y divide-line">
            {shown.map((e) => {
              const canFix = writable && (canManage(role) || e.r.contributor_id === user.id);
              return (
                <li key={e.r.id} className="flex gap-3 px-5 py-4">
                  <div className="min-w-0 flex-1">
                    <p className={cn("text-[14.5px] leading-relaxed", style !== "ieee" && "pl-6 -indent-6")}>{e.text}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted">
                      {e.inText ? <span>In text: <span className="text-ink">{e.inText}</span></span> : null}
                      <ReviewStatusBadge status={e.r.review_status} />
                      <Link href={`${base}/library/${e.r.id}`} className="hover:text-ink">Open source</Link>
                      {e.missing.length ? (
                        <span className="flex items-center gap-1 text-peach-ink">
                          <AlertTriangle className="size-3.5" /> Missing {e.missing.join(", ")}
                          {canFix ? <Link href={`${base}/library/${e.r.id}/edit`} className="ml-1 font-medium underline-offset-2 hover:underline">Fix</Link> : null}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <CopyButton text={e.text} label="Copy reference" />
                </li>
              );
            })}
          </ol>
        </Card>
      )}
    </div>
  );
}
