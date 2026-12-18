"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight, Copy, Highlighter, Loader2, Lock, Minus, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ANNOTATION_FILL, toPageRects, type Annotation, type AnnotationColor, type AnnotationRect } from "@/lib/annotations";
import { createAnnotation, listAnnotations } from "@/server/actions/annotations";
import { subscribeAuthed } from "@/lib/supabase/realtime";
import { cn } from "@/lib/utils";
import { AnnotationPanel, ColorSwatches } from "./pdf-annotation-panel";

type PdfDoc = import("pdfjs-dist").PDFDocumentProxy;

export type AnnotationAccess = { fileId: string; userId: string; canAnnotate: boolean; canModerate: boolean };

type Selection = { text: string; rects: AnnotationRect[] };

/**
 * Renders a PDF page by page with a selectable text layer.
 * Selecting text offers "Copy with page", which keeps the page number for citations and findings.
 * With `annotations`, selections can be saved as highlights with notes, shared with the team or kept private.
 */
export function PdfViewer({
  src,
  onQuote,
  annotations: access,
}: {
  src: string;
  onQuote?: (quote: string, page: number) => void;
  annotations?: AnnotationAccess;
}) {
  const [doc, setDoc] = React.useState<PdfDoc | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [page, setPage] = React.useState(1);
  const [scale, setScale] = React.useState(1.2);
  const [selection, setSelection] = React.useState<Selection | null>(null);
  const [anns, setAnns] = React.useState<Annotation[]>([]);
  const [annsLoading, setAnnsLoading] = React.useState(!!access);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [color, setColor] = React.useState<AnnotationColor>("yellow");
  const [privateNew, setPrivateNew] = React.useState(false);
  const [saving, startSaving] = React.useTransition();
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const textRef = React.useRef<HTMLDivElement>(null);
  const pageRef = React.useRef<HTMLDivElement>(null);
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const scrollTo = React.useRef<{ page: number; y: number } | null>(null);
  const fileId = access?.fileId;

  const reload = React.useCallback(async () => {
    if (!fileId) return;
    const r = await listAnnotations(fileId);
    if (r.ok) setAnns(r.data);
    setAnnsLoading(false);
  }, [fileId]);

  // Load, then follow teammates' changes live. Realtime and the reload are both RLS-scoped,
  // so private annotations never reach anyone but their author.
  React.useEffect(() => {
    if (!fileId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const bump = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void reload(), 200);
    };
    bump();
    const stop = subscribeAuthed(`annotations:${fileId}`, (ch) =>
      ch.on("postgres_changes", { event: "*", schema: "public", table: "pdf_annotations", filter: `file_id=eq.${fileId}` }, bump),
    );
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [fileId, reload]);

  React.useEffect(() => {
    let cancelled = false;
    let loaded: PdfDoc | null = null;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
        const task = pdfjs.getDocument({ url: src });
        loaded = await task.promise;
        if (cancelled) return void loaded.loadingTask.destroy();
        setDoc(loaded);
        // Fit width on small screens.
        const w = wrapRef.current?.clientWidth ?? 800;
        const first = await loaded.getPage(1);
        const natural = first.getViewport({ scale: 1 }).width;
        setScale(Math.min(1.5, Math.max(0.5, (w - 24) / natural)));
      } catch {
        if (!cancelled) setError("This PDF couldn't be displayed. You can still download it.");
      }
    })();
    return () => {
      cancelled = true;
      void loaded?.loadingTask.destroy();
    };
  }, [src]);

  React.useEffect(() => {
    if (!doc) return;
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<unknown> } | null = null;
    let textLayer: { cancel: () => void } | null = null;
    (async () => {
      const pdfjs = await import("pdfjs-dist");
      const p = await doc.getPage(page);
      if (cancelled) return;
      const viewport = p.getViewport({ scale });
      const canvas = canvasRef.current!;
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.floor(viewport.width * ratio);
      canvas.height = Math.floor(viewport.height * ratio);
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;
      const ctx = canvas.getContext("2d")!;
      renderTask = p.render({ canvas, canvasContext: ctx, viewport, transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : undefined });
      try {
        await renderTask.promise;
      } catch {
        return;
      }
      const container = textRef.current!;
      container.replaceChildren();
      container.style.setProperty("--total-scale-factor", String(scale));
      container.style.width = `${viewport.width}px`;
      container.style.height = `${viewport.height}px`;
      const tl = new pdfjs.TextLayer({ textContentSource: p.streamTextContent(), container, viewport });
      textLayer = tl;
      await tl.render().catch(() => undefined);
      const target = scrollTo.current;
      if (!cancelled && target && target.page === page && wrapRef.current) {
        scrollTo.current = null;
        wrapRef.current.scrollTo({ top: Math.max(0, target.y * viewport.height - 80), behavior: "smooth" });
      }
    })();
    return () => {
      cancelled = true;
      renderTask?.cancel();
      textLayer?.cancel();
    };
  }, [doc, page, scale]);

  React.useEffect(() => {
    const onSel = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.rangeCount || !textRef.current?.contains(sel.anchorNode) || !pageRef.current) return setSelection(null);
      const text = sel.toString().replace(/\s+/g, " ").trim().slice(0, 2000);
      if (!text) return setSelection(null);
      const rects = toPageRects(Array.from(sel.getRangeAt(0).getClientRects()), pageRef.current.getBoundingClientRect());
      setSelection({ text, rects });
    };
    document.addEventListener("selectionchange", onSel);
    return () => document.removeEventListener("selectionchange", onSel);
  }, []);

  if (error) return <p className="rounded-lg border border-line bg-card-muted px-4 py-6 text-center text-[13.5px] text-muted">{error}</p>;

  const pages = doc?.numPages ?? 0;
  const onPage = anns.filter((a) => a.page === page);

  const goTo = (a: Annotation) => {
    setSelectedId(a.id);
    const y = Math.min(...a.rects.map((r) => r.y), 1);
    if (a.page !== page) {
      scrollTo.current = { page: a.page, y };
      setPage(a.page);
    } else if (wrapRef.current && pageRef.current) {
      wrapRef.current.scrollTo({ top: Math.max(0, y * pageRef.current.clientHeight - 80), behavior: "smooth" });
    }
  };

  const highlight = () => {
    if (!access || !selection?.rects.length) return;
    const draft = selection;
    startSaving(async () => {
      const r = await createAnnotation({
        fileId: access.fileId,
        page,
        quote: draft.text,
        rects: draft.rects,
        color,
        visibility: privateNew ? "private" : "shared",
      });
      if (!r.ok) return void toast.error(r.error);
      window.getSelection()?.removeAllRanges();
      setSelection(null);
      setSelectedId(r.data.id);
      await reload();
      toast.success(privateNew ? "Saved a private highlight" : "Highlight saved for the team");
    });
  };

  // Clicking a highlight (without selecting text) opens it in the panel.
  const onPageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!access || !pageRef.current) return;
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed) return;
    const box = pageRef.current.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width;
    const y = (e.clientY - box.top) / box.height;
    const hit = [...onPage].reverse().find((a) => a.rects.some((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h));
    setSelectedId(hit?.id ?? null);
  };

  const viewer = (
    <div className="min-w-0 overflow-hidden rounded-xl border border-line bg-card-muted/50">
      <div className="flex flex-wrap items-center gap-2 border-b border-line bg-card px-3 py-2">
        <Button size="icon-sm" variant="ghost" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
          <ChevronLeft className="size-4" />
        </Button>
        <label className="flex items-center gap-1.5 text-[13px] text-muted">
          Page
          <input
            type="number"
            min={1}
            max={pages || 1}
            value={page}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (n >= 1 && n <= pages) setPage(n);
            }}
            className="w-14 rounded-md border border-line bg-card px-1.5 py-0.5 text-center text-ink"
          />
          of {pages || "…"}
        </label>
        <Button size="icon-sm" variant="ghost" aria-label="Next page" disabled={!pages || page >= pages} onClick={() => setPage((p) => p + 1)}>
          <ChevronRight className="size-4" />
        </Button>
        <span className="mx-1 h-5 w-px bg-line" />
        <Button size="icon-sm" variant="ghost" aria-label="Zoom out" onClick={() => setScale((s) => Math.max(0.5, +(s - 0.15).toFixed(2)))}>
          <Minus className="size-4" />
        </Button>
        <span className="w-12 text-center text-[12.5px] tabular-nums text-muted">{Math.round(scale * 100)}%</span>
        <Button size="icon-sm" variant="ghost" aria-label="Zoom in" onClick={() => setScale((s) => Math.min(3, +(s + 0.15).toFixed(2)))}>
          <Plus className="size-4" />
        </Button>
        {selection ? (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                await navigator.clipboard.writeText(`"${selection.text}" (p. ${page})`);
                toast.success("Quote copied with page number");
              }}
            >
              <Copy className="size-3.5" /> Copy with page
            </Button>
            {access?.canAnnotate ? (
              <div className="flex items-center gap-2 rounded-lg border border-line bg-card px-2 py-1">
                <ColorSwatches value={color} onChange={setColor} size="sm" />
                <label className="flex items-center gap-1 text-[12px] text-muted" title="Only you will see a private highlight">
                  <input type="checkbox" checked={privateNew} onChange={(e) => setPrivateNew(e.target.checked)} className="accent-[var(--primary)]" />
                  <Lock className="size-3" /> Private
                </label>
                <Button size="xs" disabled={saving || !selection.rects.length} onClick={highlight}>
                  <Highlighter /> Highlight
                </Button>
              </div>
            ) : null}
            {onQuote ? (
              <Button size="sm" onClick={() => onQuote(selection.text, page)}>
                Use as evidence
              </Button>
            ) : null}
          </div>
        ) : access ? (
          <span className="ml-auto hidden text-[12px] text-muted sm:inline">
            {access.canAnnotate ? "Select text to highlight or copy it" : "Select text to copy it with the page number"}
          </span>
        ) : null}
      </div>
      <div ref={wrapRef} className="scrollbar-thin max-h-[78vh] overflow-auto p-3">
        {!doc ? (
          <div className="flex items-center justify-center gap-2 py-16 text-[13px] text-muted">
            <Loader2 className="size-4 animate-spin" /> Loading PDF…
          </div>
        ) : null}
        <div ref={pageRef} className="relative mx-auto w-fit bg-white shadow-sm" hidden={!doc} onClick={onPageClick}>
          <canvas ref={canvasRef} className="block" />
          {onPage.length ? (
            <div className="pointer-events-none absolute inset-0" aria-hidden>
              {onPage.flatMap((a) =>
                a.rects.map((r, i) => (
                  <span
                    key={`${a.id}-${i}`}
                    className={cn("pdf-highlight pointer-events-none", a.id === selectedId && "outline-2 outline-offset-1 outline-primary")}
                    style={{
                      left: `${r.x * 100}%`,
                      top: `${r.y * 100}%`,
                      width: `${r.w * 100}%`,
                      height: `${r.h * 100}%`,
                      background: ANNOTATION_FILL[a.color],
                    }}
                  />
                )),
              )}
            </div>
          ) : null}
          <div ref={textRef} className="pdf-text-layer" />
        </div>
      </div>
    </div>
  );

  if (!access) return viewer;
  return (
    <div className="@container">
      <div className="grid gap-3 @3xl:grid-cols-[minmax(0,1fr)_290px]">
      {viewer}
      <AnnotationPanel
        annotations={anns}
        page={page}
        selectedId={selectedId}
        userId={access.userId}
        canModerate={access.canModerate}
        loading={annsLoading}
        onSelect={goTo}
        onChanged={() => void reload()}
      />
      </div>
    </div>
  );
}
