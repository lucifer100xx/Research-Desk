"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AlertTriangle, FileUp, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { formatAuthors } from "@/lib/normalize";
import { importReferences, previewReferences, type ParsedReference } from "@/server/actions/citations";

export function ImportPanel({ workspaceId, folders }: { workspaceId: string; folders: { id: string; name: string }[] }) {
  const router = useRouter();
  const [text, setText] = React.useState("");
  const [fileName, setFileName] = React.useState<string | null>(null);
  const [preview, setPreview] = React.useState<{ format: "ris" | "bibtex"; items: ParsedReference[] } | null>(null);
  const [picked, setPicked] = React.useState<Set<string>>(new Set());
  const [relevance, setRelevance] = React.useState("");
  const [folder, setFolder] = React.useState("");
  const [tag, setTag] = React.useState("");
  const [pending, start] = React.useTransition();
  const [result, setResult] = React.useState<{ created: number; failed: { title: string; error: string }[] } | null>(null);

  const readFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 1_000_000) return void toast.error("That file is over 1 MB. Split it and import in parts.");
    setText(await f.text());
    setFileName(f.name);
    setPreview(null);
  };

  const runPreview = () =>
    start(async () => {
      setResult(null);
      const r = await previewReferences(workspaceId, text);
      if (!r.ok) return void toast.error(r.error);
      setPreview(r.data);
      setPicked(new Set(r.data.items.filter((i) => i.duplicates.length === 0).map((i) => i.key)));
    });

  const runImport = () =>
    start(async () => {
      if (!preview) return;
      const items = preview.items.filter((i) => picked.has(i.key)).map((it) => {
        const rest: Partial<ParsedReference> = { ...it };
        delete rest.key;
        delete rest.duplicates;
        return rest as Omit<ParsedReference, "key" | "duplicates">;
      });
      const r = await importReferences({
        workspace_id: workspaceId,
        format: preview.format,
        relevance,
        folder_id: folder || null,
        tags: tag.trim() ? [tag.trim()] : [],
        items,
      });
      if (!r.ok) return void toast.error(r.error);
      setResult(r.data);
      if (r.data.created) toast.success(`Imported ${r.data.created} source${r.data.created === 1 ? "" : "s"}`);
      setPreview(null);
      setText("");
      setFileName(null);
      router.refresh();
    });

  return (
    <Card className="space-y-4 p-5" id="import">
      <div>
        <h2 className="text-[18px] font-semibold">Import BibTeX or RIS</h2>
        <p className="text-[13px] text-muted">Exports from Zotero, Mendeley, EndNote or Google Scholar work. You'll see every entry before anything is saved.</p>
      </div>

      {result ? (
        <div className="rounded-lg border border-line bg-card-muted p-3 text-[13px]">
          <p>Imported {result.created} source{result.created === 1 ? "" : "s"} into the <Link className="text-primary hover:underline" href={`/w/${workspaceId}/library`}>library</Link>.</p>
          {result.failed.length ? (
            <ul className="mt-2 space-y-1 text-danger">
              {result.failed.map((f, i) => <li key={i}>{f.title}: {f.error}</li>)}
            </ul>
          ) : null}
        </div>
      ) : null}

      {!preview ? (
        <>
          <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-line-strong bg-bg/60 px-4 py-3 text-[13.5px] hover:border-primary">
            <FileUp className="size-5 text-primary" />
            <span>{fileName ?? "Choose a .bib or .ris file"}</span>
            <input type="file" accept=".bib,.bibtex,.ris,.txt,text/plain" className="sr-only" onChange={(e) => void readFile(e.target.files?.[0])} />
          </label>
          <Field label="Or paste references" htmlFor="ref-text">
            <Textarea id="ref-text" rows={6} value={text} onChange={(e) => { setText(e.target.value); setFileName(null); }} className="font-mono text-[12.5px]" placeholder={"@article{chen2024,\n  title = {AI tutors in first-year mathematics},\n  author = {Chen, Wei and Kumar, Asha},\n  year = {2024}\n}"} />
          </Field>
          <Button onClick={runPreview} disabled={pending || !text.trim()}>{pending ? <Loader2 className="animate-spin" /> : null} Preview entries</Button>
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
            <span>{preview.items.length} entries found ({preview.format === "ris" ? "RIS" : "BibTeX"}). {picked.size} selected.</span>
            <button type="button" className="text-muted hover:text-ink" onClick={() => setPreview(null)}>Start over</button>
          </div>
          <ul className="scrollbar-thin max-h-[420px] divide-y divide-line overflow-y-auto rounded-lg border border-line">
            {preview.items.map((it) => (
              <li key={it.key}>
                <label className="flex cursor-pointer items-start gap-3 px-3 py-2.5 hover:bg-card-muted">
                  <Checkbox className="mt-0.5" checked={picked.has(it.key)} onCheckedChange={(on) => {
                    const n = new Set(picked);
                    if (on) n.add(it.key);
                    else n.delete(it.key);
                    setPicked(n);
                  }} />
                  <span className="min-w-0">
                    <span className="block text-[13.5px] font-medium text-heading">{it.title}</span>
                    <span className="block text-[12px] text-muted">{[formatAuthors(it.authors, 3) || "No authors in the file", it.year ?? "no year", it.journal].filter(Boolean).join(" · ")}</span>
                    {it.duplicates.length ? (
                      <span className="mt-1 flex items-center gap-1 text-[12px] text-peach-ink">
                        <AlertTriangle className="size-3.5" /> Already in the library{it.duplicates[0].reason === "doi" ? " (same DOI)" : it.duplicates[0].reason === "title" ? " (same title)" : ""}. Unticked so it isn't added twice.
                      </span>
                    ) : null}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <Field label="Why do these sources matter?" htmlFor="imp-rel" hint="Saved on each imported source. You can refine it per source later.">
            <Textarea id="imp-rel" rows={2} value={relevance} onChange={(e) => setRelevance(e.target.value)} maxLength={4000} placeholder="e.g. Background reading on AI tutoring outcomes for the literature chapter" />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            {folders.length ? (
              <Field label="Folder" htmlFor="imp-folder">
                <Select id="imp-folder" value={folder} onChange={(e) => setFolder(e.target.value)}>
                  <option value="">No folder</option>
                  {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </Select>
              </Field>
            ) : null}
            <Field label="Tag" htmlFor="imp-tag" hint="Optional">
              <Input id="imp-tag" value={tag} onChange={(e) => setTag(e.target.value)} maxLength={40} placeholder="e.g. imported-zotero" />
            </Field>
          </div>
          <Button onClick={runImport} disabled={pending || picked.size === 0 || relevance.trim().length < 10}>
            {pending ? <Loader2 className="animate-spin" /> : null} Import {picked.size} source{picked.size === 1 ? "" : "s"}
          </Button>
        </>
      )}
    </Card>
  );
}
