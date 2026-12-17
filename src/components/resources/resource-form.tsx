"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, FileUp, Link2, Loader2, PenLine, Search, X, Fingerprint } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/client";
import { RESOURCE_TYPES, type ResourceType } from "@/lib/constants";
import { authorsToInput, normalizeDoi, parseAuthors } from "@/lib/normalize";
import { cn, formatBytes } from "@/lib/utils";
import { checkDuplicates, createResource, registerFiles, updateResource, type Duplicate, type ResourceInput } from "@/server/actions/resources";
import type { ImportedMetadata } from "@/lib/metadata";

type Mode = "doi" | "url" | "file" | "manual";

export type ResourceFormInitial = Partial<{
  type: ResourceType; title: string; description: string; authors: unknown; year: number | null; journal: string; publisher: string;
  volume: string; issue: string; pages: string; doi: string; url: string; abstract: string; summary: string; key_findings: string[];
  relevance: string; collection_reason: string; methodology: string; limitations: string; page_references: string;
  folder_id: string; research_question_id: string; tags: string[]; metadata_source: string;
}>;

const MAX_FILE = 50 * 1024 * 1024;

async function sha256(file: File) {
  const buf = await file.arrayBuffer();
  const hash = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function guessType(file: File): ResourceType {
  const n = file.name.toLowerCase();
  if (n.endsWith(".pdf")) return "pdf";
  if (/\.(csv|xlsx?|tsv)$/.test(n)) return "spreadsheet";
  if (n.endsWith(".json")) return "dataset";
  if (/\.(docx?|odt|rtf|txt|md)$/.test(n)) return "document";
  if (file.type.startsWith("image/")) return "image";
  if (file.type.startsWith("audio/")) return "audio";
  if (file.type.startsWith("video/")) return "video";
  return "other";
}

export function ResourceForm({
  workspaceId,
  resourceId,
  initial,
  folders,
  questions,
  defaultMode = "doi",
}: {
  workspaceId: string;
  resourceId?: string;
  initial?: ResourceFormInitial;
  folders: { id: string; name: string; parent_id: string | null }[];
  questions: { id: string; question: string }[];
  defaultMode?: Mode;
}) {
  const router = useRouter();
  const editing = !!resourceId;
  const [mode, setMode] = useState<Mode>(editing ? "manual" : defaultMode);
  const [pending, start] = useTransition();
  const [lookup, setLookup] = useState({ doi: "", loading: false, error: "" });
  const [files, setFiles] = useState<{ file: File; hash: string | null }[]>([]);
  const [duplicates, setDuplicates] = useState<Duplicate[] | null>(null);
  const [fileDupes, setFileDupes] = useState<Duplicate[]>([]);
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [progress, setProgress] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [v, setV] = useState({
    type: (initial?.type ?? "paper") as ResourceType,
    title: initial?.title ?? "",
    description: initial?.description ?? "",
    authors: authorsToInput(initial?.authors),
    year: initial?.year ? String(initial.year) : "",
    journal: initial?.journal ?? "",
    publisher: initial?.publisher ?? "",
    volume: initial?.volume ?? "",
    issue: initial?.issue ?? "",
    pages: initial?.pages ?? "",
    doi: initial?.doi ?? "",
    url: initial?.url ?? "",
    abstract: initial?.abstract ?? "",
    summary: initial?.summary ?? "",
    key_findings: (initial?.key_findings ?? []).join("\n"),
    relevance: initial?.relevance ?? "",
    collection_reason: initial?.collection_reason ?? "",
    methodology: initial?.methodology ?? "",
    limitations: initial?.limitations ?? "",
    page_references: initial?.page_references ?? "",
    folder_id: initial?.folder_id ?? "",
    research_question_id: initial?.research_question_id ?? "",
    tags: (initial?.tags ?? []).join(", "),
    metadata_source: initial?.metadata_source ?? "manual",
  });
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value });
  const [showMeta, setShowMeta] = useState(editing || mode === "manual");

  async function runLookup() {
    const doi = normalizeDoi(lookup.doi);
    if (!doi) return setLookup({ ...lookup, error: "That doesn't look like a DOI. DOIs start with 10. — for example 10.1038/nature12373" });
    setLookup({ ...lookup, loading: true, error: "" });
    const res = await fetch(`/api/metadata?doi=${encodeURIComponent(doi)}`);
    const body = (await res.json()) as { metadata?: ImportedMetadata; error?: string };
    if (!res.ok || !body.metadata) {
      setLookup({ doi: lookup.doi, loading: false, error: body.error ?? "Lookup failed. Enter the details by hand." });
      setV({ ...v, doi });
      setShowMeta(true);
      return;
    }
    const m = body.metadata;
    setV({
      ...v,
      type: m.type,
      title: m.title,
      authors: authorsToInput(m.authors),
      year: m.year ? String(m.year) : "",
      journal: m.journal ?? "",
      publisher: m.publisher ?? "",
      volume: m.volume ?? "",
      issue: m.issue ?? "",
      pages: m.pages ?? "",
      doi: m.doi ?? doi,
      url: m.url ?? v.url,
      abstract: m.abstract ?? "",
      metadata_source: m.source,
    });
    setLookup({ doi: lookup.doi, loading: false, error: "" });
    setShowMeta(true);
    toast.success(`Filled in from ${m.source === "crossref" ? "Crossref" : "OpenAlex"}. Check the details before saving.`);
  }

  async function addFiles(list: FileList | null) {
    if (!list) return;
    const picked = [...list].slice(0, 10);
    const tooBig = picked.filter((f) => f.size > MAX_FILE);
    if (tooBig.length) toast.error(`${tooBig.map((f) => f.name).join(", ")} is over 50 MB.`);
    const ok = picked.filter((f) => f.size <= MAX_FILE);
    const hashed = await Promise.all(ok.map(async (file) => ({ file, hash: await sha256(file).catch(() => null) })));
    setFiles((f) => [...f, ...hashed]);
    const hashes = hashed.flatMap((h) => (h.hash ? [h.hash] : []));
    if (hashes.length && !editing) {
      checkDuplicates({ workspace_id: workspaceId, hashes })
        .then((d) => setFileDupes(d.filter((x) => x.reason === "file")))
        .catch(() => undefined);
    }
    if (!v.title && ok[0]) {
      setV((cur) => ({ ...cur, title: ok[0].name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "), type: guessType(ok[0]) }));
    }
    setShowMeta(true);
  }

  function payload(): ResourceInput {
    return {
      workspace_id: workspaceId,
      type: v.type,
      title: v.title,
      description: v.description,
      authors: parseAuthors(v.authors),
      year: v.year,
      journal: v.journal,
      publisher: v.publisher,
      volume: v.volume,
      issue: v.issue,
      pages: v.pages,
      doi: v.doi,
      url: v.url,
      abstract: v.abstract,
      summary: v.summary,
      key_findings: v.key_findings.split("\n").map((s) => s.replace(/^[-•*]\s*/, "").trim()).filter(Boolean),
      relevance: v.relevance,
      collection_reason: v.collection_reason,
      methodology: v.methodology,
      limitations: v.limitations,
      page_references: v.page_references,
      folder_id: v.folder_id || null,
      research_question_id: v.research_question_id || null,
      metadata_source: v.metadata_source as "manual",
      tags: v.tags.split(",").map((t) => t.trim()).filter(Boolean),
    };
  }

  async function uploadFiles(id: string) {
    if (!files.length) return true;
    const supabase = createClient();
    const uploaded: Parameters<typeof registerFiles>[2] = [];
    for (const [i, { file, hash }] of files.entries()) {
      setProgress(`Uploading ${i + 1} of ${files.length}: ${file.name}`);
      const safe = file.name.replace(/[^\w.\- ]+/g, "_").slice(-120);
      const path = `${workspaceId}/${id}/${crypto.randomUUID()}-${safe}`;
      const { error } = await supabase.storage.from("resource-files").upload(path, file, { contentType: file.type || undefined, upsert: false });
      if (error) {
        toast.error(`Couldn't upload ${file.name}: ${error.message}`);
        continue;
      }
      uploaded.push({ storage_path: path, file_name: file.name, mime_type: file.type || null, size_bytes: file.size, sha256: hash });
    }
    setProgress(null);
    if (uploaded.length) {
      const res = await registerFiles(workspaceId, id, uploaded);
      if (!res.ok) toast.error(res.error);
    }
    return uploaded.length === files.length;
  }

  function submit(allowDuplicate = false) {
    start(async () => {
      const data = payload();
      if (editing) {
        const res = await updateResource(resourceId!, data);
        if (!res.ok) {
          setErrors(res.fieldErrors ?? {});
          return void toast.error(res.error);
        }
        await uploadFiles(resourceId!);
        toast.success("Saved");
        router.push(`/w/${workspaceId}/library/${resourceId}`);
        router.refresh();
        return;
      }
      const res = await createResource(data, { fileHashes: files.map((f) => f.hash).filter((h): h is string => !!h), allowDuplicate });
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        setShowMeta(true);
        return void toast.error(res.error);
      }
      setErrors({});
      if (res.data.duplicates?.length) {
        setDuplicates(res.data.duplicates);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      await uploadFiles(res.data.id);
      toast.success("Added to the library");
      router.push(`/w/${workspaceId}/library/${res.data.id}`);
    });
  }

  const tabs: { value: Mode; label: string; icon: typeof Search }[] = [
    { value: "doi", label: "DOI", icon: Search },
    { value: "url", label: "Link", icon: Link2 },
    { value: "file", label: "Upload files", icon: FileUp },
    { value: "manual", label: "Manual entry", icon: PenLine },
  ];

  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(false); }} className="space-y-6">
      {duplicates?.length ? (
        <div role="alert" className="rounded-xl border border-peach bg-peach-soft p-4">
          <p className="flex items-center gap-2 font-medium text-peach-ink"><AlertTriangle className="size-4" /> This looks like something already in the library</p>
          <ul className="mt-2 space-y-1 text-[13.5px]">
            {duplicates.map((d) => (
              <li key={d.id}>
                <Link href={`/w/${workspaceId}/library/${d.id}`} className="font-medium text-ink underline" target="_blank">{d.title}</Link>
                <span className="text-muted"> — same {d.reason === "doi" ? "DOI" : d.reason === "url" ? "link" : d.reason === "file" ? "file" : "title"}
                  {d.contributor ? `, added by ${d.contributor}` : ""}{d.deleted ? " (in trash)" : ""}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => setDuplicates(null)}>Go back</Button>
            <Button size="sm" onClick={() => { setDuplicates(null); submit(true); }} disabled={pending}>Add it anyway</Button>
          </div>
        </div>
      ) : null}

      {!editing ? (
        <Card className="p-5">
          <div className="mb-4 flex flex-wrap gap-1 rounded-lg border border-line bg-card-muted p-1" role="tablist" aria-label="How to add">
            {tabs.map(({ value, label, icon: Icon }) => (
              <button key={value} type="button" role="tab" aria-selected={mode === value}
                onClick={() => { setMode(value); if (value === "manual") setShowMeta(true); }}
                className={cn("flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-[13px]", mode === value ? "bg-card font-medium text-heading shadow-sm" : "text-muted")}>
                <Icon className="size-4" /> {label}
              </button>
            ))}
          </div>
          {mode === "doi" ? (
            <div>
              <Field label="DOI" htmlFor="doi-lookup" error={lookup.error || undefined} hint="We'll look it up on Crossref (or OpenAlex) and fill in what they have. You can correct anything.">
                <div className="flex gap-2">
                  <Input id="doi-lookup" placeholder="10.1016/j.compedu.2024.105012 or https://doi.org/…" value={lookup.doi}
                    onChange={(e) => setLookup({ ...lookup, doi: e.target.value })}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void runLookup(); } }} />
                  <Button type="button" onClick={runLookup} disabled={lookup.loading || !lookup.doi.trim()}>
                    {lookup.loading ? <Loader2 className="animate-spin" /> : <Search />} Look up
                  </Button>
                </div>
              </Field>
            </div>
          ) : mode === "url" ? (
            <div className="space-y-3">
              <Field label="Link" htmlFor="url-input" error={errors.url}>
                <Input id="url-input" type="url" placeholder="https://…" value={v.url}
                  onChange={(e) => {
                    const url = e.target.value;
                    const doi = normalizeDoi(url);
                    setV({ ...v, url, doi: doi ?? v.doi, type: v.type === "paper" && !doi ? "website" : v.type });
                  }} />
              </Field>
              {normalizeDoi(v.url) ? (
                <p className="text-[13px] text-muted">This link contains a DOI. <button type="button" className="text-primary underline" onClick={() => { setMode("doi"); setLookup({ doi: v.url, loading: false, error: "" }); }}>Look it up</button></p>
              ) : null}
              <Button type="button" variant="secondary" size="sm" onClick={() => setShowMeta(true)}>Continue</Button>
            </div>
          ) : mode === "file" ? (
            <div>
              <button type="button" onClick={() => fileInput.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); void addFiles(e.dataTransfer.files); }}
                className="flex w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-line-strong bg-bg px-6 py-10 text-center hover:border-primary">
                <FileUp className="size-7 text-primary" strokeWidth={1.5} />
                <span className="mt-2 text-[14px] font-medium text-heading">Drop files here or choose them</span>
                <span className="mt-1 text-[12.5px] text-muted">PDF, Word, CSV, Excel, JSON, images, audio. Up to 50 MB each.</span>
              </button>
              <input ref={fileInput} type="file" multiple className="sr-only" onChange={(e) => void addFiles(e.target.files)} />
            </div>
          ) : (
            <p className="text-[13.5px] text-muted">Fill in what you know below. Only the title and why it matters are required.</p>
          )}
          {files.length ? (
            <ul className="mt-4 space-y-1.5">
              {files.map(({ file, hash }, i) => (
                <li key={i} className="flex items-center gap-2 rounded-lg border border-line bg-bg px-3 py-2 text-[13px]">
                  <FileUp className="size-4 text-muted" />
                  <span className="min-w-0 flex-1 truncate">{file.name}</span>
                  <span className="text-muted">{formatBytes(file.size)}</span>
                  {hash ? <span title={`SHA-256 ${hash}`}><Fingerprint className="size-3.5 text-sage-ink" aria-label="Fingerprinted for duplicate detection" /></span> : null}
                  <button type="button" aria-label={`Remove ${file.name}`} onClick={() => setFiles(files.filter((_, j) => j !== i))} className="text-muted hover:text-danger"><X className="size-4" /></button>
                </li>
              ))}
            </ul>
          ) : null}
          {fileDupes.length ? (
            <p role="status" className="mt-3 flex gap-2 rounded-lg bg-peach-soft px-3 py-2 text-[13px] text-peach-ink">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span>
                The same file is already in this workspace:{" "}
                {fileDupes.map((d, i) => (
                  <span key={d.id}>
                    {i ? ", " : ""}
                    <Link href={`/w/${workspaceId}/library/${d.id}`} target="_blank" className="font-medium underline">{d.title}</Link>
                  </span>
                ))}
                . You can still add it if it belongs here twice.
              </span>
            </p>
          ) : null}
        </Card>
      ) : null}

      {showMeta || editing ? (
        <>
          <Card className="space-y-4 p-5">
            <h2 className="text-[17px] font-semibold">Details</h2>
            <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
              <Field label="Title" htmlFor="title" error={errors.title}>
                <Input id="title" value={v.title} onChange={set("title")} required />
              </Field>
              <Field label="Type" htmlFor="type">
                <Select id="type" value={v.type} onChange={set("type")}>
                  {RESOURCE_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </Select>
              </Field>
            </div>
            <Field label="Authors" htmlFor="authors" hint='Separate people with semicolons: "Chen, Wei; Kumar, Asha"'>
              <Input id="authors" value={v.authors} onChange={set("authors")} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-[100px_1fr_1fr]">
              <Field label="Year" htmlFor="year" error={errors.year}><Input id="year" inputMode="numeric" value={v.year} onChange={set("year")} /></Field>
              <Field label="Journal or source" htmlFor="journal"><Input id="journal" value={v.journal} onChange={set("journal")} /></Field>
              <Field label="Publisher" htmlFor="publisher"><Input id="publisher" value={v.publisher} onChange={set("publisher")} /></Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Volume" htmlFor="volume"><Input id="volume" value={v.volume} onChange={set("volume")} /></Field>
              <Field label="Issue" htmlFor="issue"><Input id="issue" value={v.issue} onChange={set("issue")} /></Field>
              <Field label="Pages" htmlFor="pages"><Input id="pages" value={v.pages} onChange={set("pages")} /></Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="DOI" htmlFor="doi"><Input id="doi" value={v.doi} onChange={set("doi")} /></Field>
              <Field label="Original source URL" htmlFor="url" error={errors.url}><Input id="url" type="url" value={v.url} onChange={set("url")} /></Field>
            </div>
            <Field label="Abstract" htmlFor="abstract"><Textarea id="abstract" rows={4} value={v.abstract} onChange={set("abstract")} /></Field>
            {v.metadata_source !== "manual" ? (
              <p className="text-[12.5px] text-muted">Metadata source: <Badge>{v.metadata_source}</Badge> — corrections you make are kept.</p>
            ) : null}
          </Card>

          <Card className="space-y-4 p-5">
            <div>
              <h2 className="text-[17px] font-semibold">Why it matters</h2>
              <p className="text-[13px] text-muted">This is what makes the library useful to the rest of your team.</p>
            </div>
            <Field label="Research relevance" htmlFor="relevance" error={errors.relevance} hint="Required. One or two sentences is enough.">
              <Textarea id="relevance" rows={3} value={v.relevance} onChange={set("relevance")} placeholder="e.g. Gives effect sizes for AI tutoring on engagement in first-year courses, which answers RQ1 directly." required />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Research question" htmlFor="rq">
                <Select id="rq" value={v.research_question_id} onChange={set("research_question_id")}>
                  <option value="">Not linked</option>
                  {questions.map((q, i) => <option key={q.id} value={q.id}>RQ{i + 1}: {q.question.slice(0, 70)}</option>)}
                </Select>
              </Field>
              <Field label="Why you collected it" htmlFor="collection_reason" hint="Optional context, e.g. recommended by supervisor">
                <Input id="collection_reason" value={v.collection_reason} onChange={set("collection_reason")} />
              </Field>
            </div>
            <Field label="Summary" htmlFor="summary"><Textarea id="summary" rows={3} value={v.summary} onChange={set("summary")} /></Field>
            <Field label="Key findings" htmlFor="key_findings" hint="One per line"><Textarea id="key_findings" rows={3} value={v.key_findings} onChange={set("key_findings")} /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Methodology" htmlFor="methodology"><Textarea id="methodology" rows={2} value={v.methodology} onChange={set("methodology")} /></Field>
              <Field label="Limitations" htmlFor="limitations"><Textarea id="limitations" rows={2} value={v.limitations} onChange={set("limitations")} /></Field>
            </div>
            <Field label="Page references" htmlFor="page_references" hint="e.g. p. 7 (sample), pp. 12–14 (results)"><Input id="page_references" value={v.page_references} onChange={set("page_references")} /></Field>
          </Card>

          <Card className="space-y-4 p-5">
            <h2 className="text-[17px] font-semibold">Organize</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Folder" htmlFor="folder">
                <Select id="folder" value={v.folder_id} onChange={set("folder_id")}>
                  <option value="">No folder</option>
                  {folders.map((f) => <option key={f.id} value={f.id}>{f.parent_id ? "— " : ""}{f.name}</option>)}
                </Select>
              </Field>
              <Field label="Tags" htmlFor="tags" hint="Comma separated"><Input id="tags" value={v.tags} onChange={set("tags")} /></Field>
            </div>
            <Field label="Description or notes" htmlFor="description"><Textarea id="description" rows={2} value={v.description} onChange={set("description")} /></Field>
            {editing ? (
              <div>
                <p className="mb-1.5 text-[13px] font-medium text-heading">Attach more files</p>
                <input type="file" multiple onChange={(e) => void addFiles(e.target.files)} className="text-[13px]" />
                {files.length ? <p className="mt-1 text-[12.5px] text-muted">{files.length} file(s) will upload when you save.</p> : null}
              </div>
            ) : null}
          </Card>

          <div className="sticky bottom-20 z-10 flex items-center justify-end gap-3 rounded-xl border border-line bg-card/95 p-3 shadow-soft backdrop-blur-sm lg:bottom-4">
            {progress ? <span className="mr-auto text-[12.5px] text-muted">{progress}</span> : null}
            <Button variant="ghost" onClick={() => router.back()}>Cancel</Button>
            <Button type="submit" disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : null} {editing ? "Save changes" : "Add to library"}</Button>
          </div>
        </>
      ) : null}
    </form>
  );
}
