import { describe, expect, it } from "vitest";
import { formatBibliography, formatInText, missingFields, parseReferences, toBibtex, toCsl, toRis, sortForBibliography, type CitableResource } from "@/lib/citations";

const base: CitableResource = {
  id: "r1", type: "journal_article", title: "AI tutors and student engagement", authors: [{ family: "Chen", given: "Wei" }, { family: "Kumar", given: "Asha" }],
  year: 2023, journal: "Computers & Education", publisher: null, volume: "198", issue: "2", pages: "104-118", doi: "10.1016/j.compedu.2023.104", url: null,
};
const bare: CitableResource = {
  id: "r2", type: "website", title: "Campus AI guidance", authors: [], year: null, journal: null, publisher: null, volume: null, issue: null, pages: null, doi: null,
  url: "https://example.edu/ai-guidance",
};

describe("toCsl", () => {
  it("only includes fields that exist", () => {
    const csl = toCsl(bare);
    expect(csl).not.toHaveProperty("author");
    expect(csl).not.toHaveProperty("issued");
    expect(csl).not.toHaveProperty("DOI");
    expect(csl).toMatchObject({ type: "webpage", URL: bare.url });
  });

  it("cites a paper with a journal as a journal article", () => {
    expect(toCsl({ ...base, type: "paper" }).type).toBe("article-journal");
    expect(toCsl({ ...base, type: "paper", journal: null }).type).toBe("article");
  });
});

describe("formatBibliography", () => {
  it("formats APA from stored metadata", () => {
    const [ref] = formatBibliography([base], "apa");
    expect(ref).toContain("Chen, W., & Kumar, A. (2023)");
    expect(ref).toContain("Computers & Education");
    expect(ref).toContain("https://doi.org/10.1016/j.compedu.2023.104");
  });

  it("never invents a year, author or DOI that isn't stored", () => {
    const [ref] = formatBibliography([bare], "apa");
    expect(ref).toContain("n.d.");
    expect(ref).not.toMatch(/\b(19|20)\d{2}\b/);
    expect(ref).not.toContain("doi.org");
  });

  it("numbers IEEE entries by their position", () => {
    const refs = formatBibliography([base, bare], "ieee");
    expect(refs[0].startsWith("[1]")).toBe(true);
    expect(refs[1].startsWith("[2]")).toBe(true);
  });

  it.each(["apa", "ieee", "mla", "chicago", "harvard"] as const)("produces %s output for every source", (style) => {
    const refs = formatBibliography([base, bare], style);
    expect(refs).toHaveLength(2);
    for (const r of refs) expect(r.length).toBeGreaterThan(10);
    expect(formatInText(base, style)).not.toBe("");
  });
});

describe("missingFields", () => {
  it("flags what a citation needs instead of filling it in", () => {
    expect(missingFields(base)).toEqual([]);
    expect(missingFields({ ...base, authors: [], year: null, journal: null, doi: null, volume: null })).toEqual(["authors", "year", "journal", "volume or DOI"]);
    expect(missingFields({ ...bare, url: null })).toContain("URL");
  });
});

describe("BibTeX and RIS", () => {
  it("round-trips through BibTeX", () => {
    const [back] = parseReferences(toBibtex([base]));
    expect(back).toMatchObject({ title: base.title, year: 2023, journal: base.journal, doi: base.doi, volume: "198" });
    expect(back.authors).toEqual(base.authors);
  });

  it("round-trips through RIS", () => {
    const [back] = parseReferences(toRis([base]));
    expect(back).toMatchObject({ title: base.title, year: 2023, doi: base.doi });
  });

  it("drops entries with no title and impossible years", () => {
    const parsed = parseReferences(`@article{a, title={Real paper}, year={20230}}\n@misc{b, author={Nobody}}`);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].year).toBeNull();
  });
});

describe("sortForBibliography", () => {
  it("orders by first author, then year, falling back to title", () => {
    const sorted = sortForBibliography([
      { ...base, id: "z", authors: [{ family: "Zhou" }] },
      { ...bare, id: "c", title: "Campus guidance" },
      { ...base, id: "a2", year: 2024, authors: [{ family: "Ahmed" }] },
      { ...base, id: "a1", year: 2020, authors: [{ family: "Ahmed" }] },
    ]);
    expect(sorted.map((r) => r.id)).toEqual(["a1", "a2", "c", "z"]);
  });
});
