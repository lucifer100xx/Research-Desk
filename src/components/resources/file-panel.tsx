"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Download, FileText, Image as ImageIcon, Sheet, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PdfViewer } from "./pdf-viewer";
import { DataPreview, dataKindFor } from "@/components/data/data-preview";
import { deleteFile } from "@/server/actions/resources";
import { cn, formatBytes } from "@/lib/utils";

export type FileRow = { id: string; file_name: string; mime_type: string | null; size_bytes: number; created_at: string };

function kindOf(f: FileRow) {
  const name = f.file_name.toLowerCase();
  if (f.mime_type === "application/pdf" || name.endsWith(".pdf")) return "pdf" as const;
  if (f.mime_type?.startsWith("image/") && !name.endsWith(".svg")) return "image" as const;
  if (f.mime_type?.startsWith("video/")) return "video" as const;
  if (f.mime_type?.startsWith("audio/")) return "audio" as const;
  return dataKindFor(f.file_name, f.mime_type) ? ("data" as const) : ("other" as const);
}

export function FilePanel({
  workspaceId,
  files,
  canDelete,
  annotate,
}: {
  workspaceId: string;
  files: FileRow[];
  canDelete: boolean;
  annotate?: { userId: string; canAnnotate: boolean; canModerate: boolean };
}) {
  const router = useRouter();
  const [active, setActive] = React.useState(files[0]?.id);
  const [pending, start] = React.useTransition();
  const file = files.find((f) => f.id === active) ?? files[0];

  if (!files.length)
    return <p className="rounded-xl border border-dashed border-line-strong bg-card/60 px-6 py-10 text-center text-[13.5px] text-muted">No files attached. Edit the resource to upload a PDF, image or dataset.</p>;

  const kind = kindOf(file);
  const src = `/api/files/${file.id}`;
  return (
    <div className="space-y-3">
      <ul className="flex flex-wrap gap-2">
        {files.map((f) => {
          const k = kindOf(f);
          const Icon = k === "image" ? ImageIcon : k === "data" ? Sheet : FileText;
          return (
            <li key={f.id}>
              <div className={cn("flex items-center gap-1 rounded-lg border pl-2.5 text-[13px]", f.id === file.id ? "border-primary/40 bg-primary-soft" : "border-line bg-card")}>
                <button type="button" onClick={() => setActive(f.id)} className="flex max-w-[260px] items-center gap-1.5 py-1.5">
                  <Icon className="size-3.5 shrink-0 text-muted" />
                  <span className="truncate">{f.file_name}</span>
                  <span className="shrink-0 text-[11.5px] text-muted">{formatBytes(f.size_bytes)}</span>
                </button>
                <a href={`/api/files/${f.id}?download=1`} className="rounded p-1.5 text-muted hover:text-primary" aria-label={`Download ${f.file_name}`}>
                  <Download className="size-3.5" />
                </a>
                {canDelete ? (
                  <button
                    type="button"
                    className="mr-1 rounded p-1 text-muted hover:text-danger"
                    aria-label={`Delete ${f.file_name}`}
                    disabled={pending}
                    onClick={() => {
                      if (!confirm(`Delete ${f.file_name}? This removes the stored file.`)) return;
                      start(async () => {
                        const r = await deleteFile(workspaceId, f.id);
                        if (!r.ok) toast.error(r.error);
                        else router.refresh();
                      });
                    }}
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
      {kind === "pdf" ? <PdfViewer key={file.id} src={src} annotations={annotate ? { fileId: file.id, ...annotate } : undefined} /> : null}
      {kind === "image" ? (
        // eslint-disable-next-line @next/next/no-img-element -- signed, private storage URL
        <img src={src} alt={file.file_name} className="mx-auto max-h-[75vh] rounded-xl border border-line bg-card object-contain" />
      ) : null}
      {kind === "video" ? <video src={src} controls className="w-full rounded-xl border border-line bg-black" /> : null}
      {kind === "audio" ? <audio src={src} controls className="w-full" /> : null}
      {kind === "data" ? <DataPreview key={file.id} src={src} kind={dataKindFor(file.file_name, file.mime_type)!} /> : null}
      {kind === "other" ? (
        <div className="rounded-xl border border-line bg-card px-6 py-10 text-center">
          <p className="text-[13.5px] text-muted">There's no in-browser preview for this file type.</p>
          <Button className="mt-3" size="sm" asChild>
            <a href={`${src}?download=1`}>
              <Download className="size-3.5" /> Download {file.file_name}
            </a>
          </Button>
        </div>
      ) : null}
    </div>
  );
}
