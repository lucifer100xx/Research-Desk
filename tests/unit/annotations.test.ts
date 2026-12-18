import { describe, expect, it } from "vitest";
import { toPageRects } from "@/lib/annotations";

const page = { left: 100, top: 50, width: 400, height: 800 };

describe("toPageRects", () => {
  it("converts client rects to page-relative units", () => {
    expect(toPageRects([{ left: 140, top: 130, width: 200, height: 16 }], page)).toEqual([{ x: 0.1, y: 0.1, w: 0.5, h: 0.02 }]);
  });

  it("merges adjacent pieces on the same line", () => {
    const r = toPageRects(
      [
        { left: 140, top: 130, width: 60, height: 16 },
        { left: 201, top: 131, width: 80, height: 16 },
      ],
      page,
    );
    expect(r).toHaveLength(1);
    expect(r[0].x).toBe(0.1);
    expect(r[0].w).toBeCloseTo(0.3525, 3);
  });

  it("keeps separate lines apart and drops empty rects", () => {
    const r = toPageRects(
      [
        { left: 140, top: 130, width: 60, height: 16 },
        { left: 140, top: 150, width: 60, height: 16 },
        { left: 140, top: 170, width: 0, height: 16 },
      ],
      page,
    );
    expect(r).toHaveLength(2);
  });

  it("clamps rects that spill past the page", () => {
    const [r] = toPageRects([{ left: 50, top: 40, width: 600, height: 20 }], page);
    expect(r.x).toBe(0);
    expect(r.y).toBe(0);
    expect(r.w).toBeLessThanOrEqual(1);
  });
});
