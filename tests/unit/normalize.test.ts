import { describe, expect, it } from "vitest";
import { authorsToInput, formatAuthors, isSafeHttpUrl, normalizeDoi, normalizeUrl, parseAuthors } from "@/lib/normalize";

describe("normalizeDoi", () => {
  it.each([
    ["10.1000/XYZ123", "10.1000/xyz123"],
    ["https://doi.org/10.1000/xyz123", "10.1000/xyz123"],
    ["http://dx.doi.org/10.1000/xyz123", "10.1000/xyz123"],
    ["doi: 10.1000/xyz123.", "10.1000/xyz123"],
    ["https%3A%2F%2Fdoi.org%2F10.1000%2Fabc", "10.1000/abc"],
  ])("normalizes %s", (input, expected) => {
    expect(normalizeDoi(input)).toBe(expected);
  });

  it("rejects things that are not DOIs", () => {
    expect(normalizeDoi("not a doi")).toBeNull();
    expect(normalizeDoi("10.12/too-short-prefix")).toBeNull();
    expect(normalizeDoi("")).toBeNull();
    expect(normalizeDoi(null)).toBeNull();
  });
});

describe("normalizeUrl", () => {
  it("treats cosmetic differences as the same page", () => {
    const a = normalizeUrl("https://www.Example.org/paper/?utm_source=x&b=2&a=1#section");
    const b = normalizeUrl("http://example.org/paper?a=1&b=2");
    expect(a).toBe("example.org/paper?a=1&b=2");
    expect(b).toBe(a);
  });

  it("refuses non-web schemes", () => {
    expect(normalizeUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeUrl("ftp://example.org/file")).toBeNull();
    expect(normalizeUrl("not a url")).toBeNull();
  });

  it("only calls http and https safe", () => {
    expect(isSafeHttpUrl("https://example.org")).toBe(true);
    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpUrl("data:text/html,hi")).toBe(false);
  });
});

describe("authors", () => {
  it("parses semicolon lists in family, given form", () => {
    expect(parseAuthors("Chen, Wei; Kumar, A.")).toEqual([
      { family: "Chen", given: "Wei" },
      { family: "Kumar", given: "A." },
    ]);
  });

  it("parses natural order joined with and", () => {
    expect(parseAuthors("Wei Chen and Asha Kumar")).toEqual([
      { given: "Wei", family: "Chen" },
      { given: "Asha", family: "Kumar" },
    ]);
  });

  it("keeps single names and organisations as literals", () => {
    expect(parseAuthors("UNESCO")).toEqual([{ literal: "UNESCO" }]);
  });

  it("formats short lists in full and long lists with et al.", () => {
    const three = parseAuthors("Chen, Wei; Kumar, Asha; Rahman, Maya");
    expect(formatAuthors(three)).toBe("Chen, W.; Kumar, A.; Rahman, M.");
    const four = [...three, { family: "Okafor", given: "Ngozi" }];
    expect(formatAuthors(four)).toBe("Chen et al.");
    expect(formatAuthors([])).toBe("");
    expect(formatAuthors("garbage")).toBe("");
  });

  it("round-trips through the form input", () => {
    const input = "Chen, Wei; UNESCO";
    expect(authorsToInput(parseAuthors(input))).toBe(input);
  });
});
