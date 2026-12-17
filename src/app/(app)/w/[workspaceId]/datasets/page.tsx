import type { Metadata } from "next";
import Link from "next/link";
import { Database, Download, FileSpreadsheet, Plus } from "lucide-react";
import { getWorkspaceContext, isUuid } from "@/server/session";
import { getPeopleMap } from "@/server/queries";
import { canEdit } from "@/lib/permissions";
import { dataKindFor } from "@/lib/data-kind";
import { cn, displayName, formatBytes, timeAgo } from "@/lib/utils";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ReviewStatusBadge } from "@/components/ui/status";
import { DataPreview } from "@/components/data/data-preview";

export const metadata: Metadata = { title: "Datasets" };

const TABULAR = new Set(["csv", "tsv", "json", "xlsx"]);

export default async function DatasetsPage({ params, searchParams }: { params: Promise<{ workspaceId: string }>; searchParams: Promise<{ file?: string }> }) {
  const { workspaceId } = await params;
  const sp = await searchParams;
  const { supabase, role, workspace } = await getWorkspaceContext(workspaceId);

  const [{ data: files }, { data: typed }, people] = await Promise.all([
    supabase
      .from("resource_files")
      .select("id, file_name, mime_type, size_bytes, created_at, resource:resources!inner(id, title, type, review_status, contributor_id, deleted_at, description)")
      .eq("workspace_id", workspaceId)
      .is("resource.deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(1000),
    supabase.from("resources").select("id, title, type, review_status, contributor_id, url, created_at").eq("workspace_id", workspaceId).is("deleted_at", null).in("type", ["dataset", "spreadsheet"]),
    getPeopleMap(workspaceId),
  ]);

  const dataFiles = (files ?? []).filter((f) => TABULAR.has(dataKindFor(f.file_name, f.mime_type) ?? ""));
  const withFiles = new Set(dataFiles.map((f) => f.resource.id));
  const linkOnly = (typed ?? []).filter((r) => !withFiles.has(r.id));
  const selected = dataFiles.find((f) => f.id === sp.file) ?? (isUuid(sp.file) ? undefined : dataFiles[0]);
  const writable = canEdit(role) && !workspace.archived_at;
  const base = `/w/${workspaceId}`;

  return (
    <div>
      <PageHeader
        title="Datasets"
        description="Spreadsheets and data files from the library. Previews and column summaries run in your browser; the files stay in private storage."
        actions={writable ? <Button asChild><Link href={`${base}/library/new?mode=file&type=dataset`}><Plus /> Add dataset</Link></Button> : null}
      />

      {dataFiles.length === 0 && linkOnly.length === 0 ? (
        <EmptyState
          icon={<Database />}
          title="No datasets yet"
          description="Upload a CSV, TSV, JSON or Excel file to the library and it appears here with a preview and per-column statistics."
          action={writable ? <Button asChild><Link href={`${base}/library/new?mode=file&type=dataset`}><Plus /> Upload a dataset</Link></Button> : null}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
          <div className="min-w-0 space-y-4">
            {dataFiles.length ? (
              <ul className="space-y-2" aria-label="Data files">
                {dataFiles.map((f) => {
                  const active = selected?.id === f.id;
                  return (
                    <li key={f.id}>
                      <Link href={`${base}/datasets?file=${f.id}`} aria-current={active ? "true" : undefined} scroll={false}
                        className={cn("block rounded-xl border bg-card p-3.5 shadow-soft", active ? "border-primary ring-1 ring-primary/30" : "border-line hover:border-line-strong")}>
                        <div className="flex items-start gap-2.5">
                          <FileSpreadsheet className="mt-0.5 size-4 shrink-0 text-primary" />
                          <div className="min-w-0">
                            <p className="line-clamp-2 text-[13.5px] font-medium text-heading">{f.resource.title}</p>
                            <p className="truncate text-[12px] text-muted">{f.file_name} · {formatBytes(f.size_bytes)}</p>
                            <p className="mt-1 flex flex-wrap items-center gap-2 text-[11.5px] text-muted">
                              <ReviewStatusBadge status={f.resource.review_status} />
                              {displayName(f.resource.contributor_id ? people.get(f.resource.contributor_id) : undefined)} · {timeAgo(f.created_at)}
                            </p>
                          </div>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : null}
            {linkOnly.length ? (
              <div>
                <h2 className="mb-2 text-[12px] font-medium uppercase tracking-wide text-muted">Without a file</h2>
                <ul className="space-y-1.5">
                  {linkOnly.map((r) => (
                    <li key={r.id}>
                      <Link href={`${base}/library/${r.id}`} className="block rounded-lg border border-line bg-card px-3 py-2 text-[13px] hover:border-line-strong">
                        {r.title}
                        <span className="block text-[11.5px] text-muted">{r.url ? "Linked dataset" : "No file or link yet"}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>

          <div className="min-w-0">
            {selected ? (
              <Card className="space-y-4 p-4 sm:p-5">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <h2 className="text-[19px] font-semibold">{selected.resource.title}</h2>
                    <p className="text-[12.5px] text-muted">{selected.file_name} · {formatBytes(selected.size_bytes)}</p>
                    {selected.resource.description ? <p className="mt-1 text-[13.5px]">{selected.resource.description}</p> : null}
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button asChild variant="secondary" size="sm"><Link href={`${base}/library/${selected.resource.id}`}>Open source</Link></Button>
                    <Button asChild variant="secondary" size="sm"><a href={`/api/files/${selected.id}?download=1`}><Download /> Download</a></Button>
                  </div>
                </div>
                <DataPreview key={selected.id} src={`/api/files/${selected.id}`} kind={dataKindFor(selected.file_name, selected.mime_type)!} />
              </Card>
            ) : (
              <p className="py-10 text-center text-[13.5px] text-muted">{dataFiles.length ? "That file isn't available. Pick one from the list." : "Datasets listed here have no uploaded file to preview."}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
