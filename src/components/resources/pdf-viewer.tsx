"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight, Copy, Loader2, Minus, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

type PdfDoc = import("pdfjs-dist").PDFDocumentProxy;

/**
 * Renders a PDF page by page with a selectable text layer.
 * Selecting text offers "Copy with page", which keeps the page number for citations and findings.
 */
export function PdfViewer({ src, onQuote }: { src: string; onQuote?: (quote: string, page: number) => void }) {
  const [doc, setDoc] = React.useState<PdfDoc | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [page, setPage] = React.useState(1);
  const [scale, setScale] = React.useState(1.2);
  const [selection, setSelection] = React.useState<string>("");
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const textRef = React.useRef<HTMLDivElement>(null);
  const wrapRef = React.useRef<HTMLDivElement>(null);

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
      if (!sel || sel.isCollapsed || !textRef.current?.contains(sel.anchorNode)) return setSelection("");
      setSelection(sel.toString().replace(/\s+/g, " ").trim().slice(0, 2000));
    };
    document.addEventListener("selectionchange", onSel);
    return () => document.removeEventListener("selectionchange", onSel);
  }, []);

  if (error) return <p className="rounded-lg border border-line bg-card-muted px-4 py-6 text-center text-[13.5px] text-muted">{error}</p>;

  const pages = doc?.numPages ?? 0;
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-card-muted/50">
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
          <div className="ml-auto flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                await navigator.clipboard.writeText(`"${selection}" (p. ${page})`);
                toast.success("Quote copied with page number");
              }}
            >
              <Copy className="size-3.5" /> Copy with page
            </Button>
            {onQuote ? (
              <Button size="sm" onClick={() => onQuote(selection, page)}>
                Use as evidence
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
      <div ref={wrapRef} className="scrollbar-thin max-h-[78vh] overflow-auto p-3">
        {!doc ? (
          <div className="flex items-center justify-center gap-2 py-16 text-[13px] text-muted">
            <Loader2 className="size-4 animate-spin" /> Loading PDF…
          </div>
        ) : null}
        <div className="relative mx-auto w-fit bg-white shadow-sm" hidden={!doc}>
          <canvas ref={canvasRef} className="block" />
          <div ref={textRef} className="pdf-text-layer" />
        </div>
      </div>
    </div>
  );
}
