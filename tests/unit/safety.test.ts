import { describe, expect, it } from "vitest";
import { safeNext } from "@/lib/safe-next";
import { toCsv } from "@/lib/csv";
import { extractMentions, splitMentions } from "@/lib/mentions";

describe("safeNext", () => {
  it("allows same-origin paths", () => {
    expect(safeNext("/w/abc/library?x=1")).toBe("/w/abc/library?x=1");
  });

  it.each(["https://evil.test", "//evil.test", "/\\evil.test", "javascript:alert(1)", "", null, undefined])(
    "falls back for %s",
    (value) => {
      expect(safeNext(value as string)).toBe("/dashboard");
    },
  );
});

describe("toCsv", () => {
  it("starts with a BOM so Excel reads UTF-8, including Bengali", () => {
    const csv = toCsv(["শিরোনাম"], [["গবেষণা"]]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain("গবেষণা");
  });

  it("quotes commas, quotes and newlines", () => {
    const csv = toCsv(["a"], [['He said "hi", then\nleft']]);
    expect(csv).toContain('"He said ""hi"", then\nleft"');
  });

  it("neutralises spreadsheet formulas", () => {
    for (const evil of ["=HYPERLINK(\"http://x\")", "+1+1", "-2+3", "@SUM(A1)"]) {
      const line = toCsv(["a"], [[evil]]).split("\r\n")[1];
      expect(line.replace(/^"/, "").startsWith("'")).toBe(true);
    }
  });

  it("writes empty cells for null and undefined", () => {
    expect(toCsv(["a", "b", "c"], [[null, undefined, 0]]).split("\r\n")[1]).toBe(",,0");
  });
});

describe("mentions", () => {
  const id = "0f8fad5b-d9cb-469f-a165-70867728950e";

  it("extracts unique ids", () => {
    expect(extractMentions(`Hi @[Dana](${id}) and again @[Dana](${id.toUpperCase()})`)).toEqual([id]);
  });

  it("ignores malformed mentions", () => {
    expect(extractMentions("@[Dana](not-a-uuid) @Dana")).toEqual([]);
  });

  it("splits text around mentions for rendering", () => {
    expect(splitMentions(`Thanks @[Dana Supervisor](${id})!`)).toEqual([
      { kind: "text", text: "Thanks " },
      { kind: "mention", name: "Dana Supervisor", id },
      { kind: "text", text: "!" },
    ]);
  });
});
