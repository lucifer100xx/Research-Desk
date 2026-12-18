import { describe, expect, it } from "vitest";
import { describe as describeTable, jsonToTable, toNumber } from "@/lib/data-stats";
import { dataKindFor } from "@/lib/data-kind";
import { customValue } from "@/lib/literature";

describe("toNumber", () => {
  it("reads plain and thousands-separated numbers", () => {
    expect(toNumber("42")).toBe(42);
    expect(toNumber("-3.5")).toBe(-3.5);
    expect(toNumber("1,234,567.8")).toBe(1234567.8);
  });

  it("does not guess at ambiguous text", () => {
    expect(toNumber("12abc")).toBeNull();
    expect(toNumber("1,23")).toBeNull();
    expect(toNumber("")).toBeNull();
  });
});

describe("column statistics", () => {
  const table = {
    columns: ["score", "group"],
    rows: [["10", "A"], ["20", "B"], ["30", "A"], ["", "A"], ["40", ""]],
  };
  const [score, group] = describeTable(table);

  it("summarises numeric columns from the values present", () => {
    expect(score).toMatchObject({ numeric: true, filled: 4, missing: 1, min: 10, max: 40, mean: 25, median: 25 });
  });

  it("counts categories instead of averaging them", () => {
    expect(group.numeric).toBe(false);
    expect(group.mean).toBeUndefined();
    expect(group.top?.[0]).toEqual({ value: "A", count: 3 });
    expect(group.missing).toBe(1);
  });
});

describe("jsonToTable", () => {
  it("unions keys across rows", () => {
    expect(jsonToTable([{ a: 1 }, { b: "x" }])).toEqual({ columns: ["a", "b"], rows: [["1", ""], ["", "x"]] });
  });

  it("finds the first array inside a wrapper object", () => {
    expect(jsonToTable({ meta: { n: 1 }, items: [{ id: 1 }] })?.rows).toEqual([["1"]]);
  });

  it("returns null for empty input", () => {
    expect(jsonToTable([])).toBeNull();
  });
});

describe("dataKindFor", () => {
  it("picks the preview by extension, then MIME type", () => {
    expect(dataKindFor("survey.CSV")).toBe("csv");
    expect(dataKindFor("export", "application/json")).toBe("json");
    expect(dataKindFor("grades.xlsx")).toBe("xlsx");
    expect(dataKindFor("paper.pdf", "application/pdf")).toBeNull();
  });
});

describe("customValue", () => {
  it("reads only string values for the column", () => {
    expect(customValue({ c1: "Survey" }, "c1")).toBe("Survey");
    expect(customValue({ c1: 5 }, "c1")).toBe("");
    expect(customValue(null, "c1")).toBe("");
    expect(customValue(["c1"], "c1")).toBe("");
  });
});
