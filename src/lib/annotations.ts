export const ANNOTATION_COLORS = ["yellow", "green", "blue", "pink"] as const;
export type AnnotationColor = (typeof ANNOTATION_COLORS)[number];

export type AnnotationRect = { x: number; y: number; w: number; h: number };

export type Annotation = {
  id: string;
  page: number;
  quote: string;
  rects: AnnotationRect[];
  color: AnnotationColor;
  note: string | null;
  visibility: "shared" | "private";
  author_id: string | null;
  author_name: string | null;
  created_at: string;
};

/** Highlight fills, translucent so the text stays readable. Same in both themes: PDFs render on white. */
export const ANNOTATION_FILL: Record<AnnotationColor, string> = {
  yellow: "rgba(250, 204, 21, 0.38)",
  green: "rgba(134, 179, 110, 0.38)",
  blue: "rgba(110, 150, 210, 0.34)",
  pink: "rgba(225, 130, 160, 0.34)",
};

export const ANNOTATION_LABEL: Record<AnnotationColor, string> = {
  yellow: "Yellow",
  green: "Green",
  blue: "Blue",
  pink: "Pink",
};

/**
 * Turns client rects of a text selection into page-relative boxes (0–1),
 * merging pieces on the same line so one highlight isn't dozens of slivers.
 */
export function toPageRects(
  clientRects: { left: number; top: number; width: number; height: number }[],
  page: { left: number; top: number; width: number; height: number },
): AnnotationRect[] {
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  const boxes = clientRects
    .filter((r) => r.width > 0.5 && r.height > 0.5)
    .map((r) => ({
      x: clamp((r.left - page.left) / page.width),
      y: clamp((r.top - page.top) / page.height),
      w: clamp(r.width / page.width),
      h: clamp(r.height / page.height),
    }))
    .filter((r) => r.w > 0 && r.h > 0)
    .sort((a, b) => a.y - b.y || a.x - b.x);
  const merged: AnnotationRect[] = [];
  for (const b of boxes) {
    const last = merged[merged.length - 1];
    const sameLine = last && Math.abs(last.y - b.y) < Math.min(last.h, b.h) * 0.5;
    const touching = last && b.x <= last.x + last.w + 0.01;
    if (last && sameLine && touching) {
      const right = Math.max(last.x + last.w, b.x + b.w);
      const bottom = Math.max(last.y + last.h, b.y + b.h);
      last.x = Math.min(last.x, b.x);
      last.y = Math.min(last.y, b.y);
      last.w = right - last.x;
      last.h = bottom - last.y;
    } else merged.push({ ...b });
  }
  const round = (n: number) => Math.round(n * 10000) / 10000;
  return merged.slice(0, 200).map((r) => ({ x: round(r.x), y: round(r.y), w: round(r.w), h: round(r.h) }));
}
