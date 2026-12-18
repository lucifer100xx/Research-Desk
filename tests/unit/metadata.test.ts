import { describe, expect, it } from "vitest";
import { fromCrossref, fromOpenAlex, stripMarkup } from "@/lib/metadata";

describe("fromCrossref", () => {
  it("maps the fields Crossref returns", () => {
    const m = fromCrossref({
      message: {
        title: ["<i>Tutoring</i> at scale"],
        author: [{ given: "Wei", family: "Chen" }, { name: "OECD" }],
        issued: { "date-parts": [[2022, 5]] },
        "container-title": ["Learning Analytics"],
        volume: "9", issue: "1", page: "1-20", DOI: "10.1234/ABC", URL: "https://doi.org/10.1234/abc",
        abstract: "<jats:p>We study &amp; report.</jats:p>",
        type: "journal-article",
      },
    });
    expect(m).toMatchObject({
      title: "Tutoring at scale", year: 2022, journal: "Learning Analytics", doi: "10.1234/abc", type: "journal_article", abstract: "We study & report.",
    });
    expect(m?.authors).toEqual([{ given: "Wei", family: "Chen" }, { literal: "OECD" }]);
  });

  it("leaves missing fields empty", () => {
    const m = fromCrossref({ message: { title: ["Untitled data"], type: "dataset" } });
    expect(m).toMatchObject({ year: null, journal: null, doi: null, authors: [], type: "dataset" });
  });

  it("rejects responses without a title", () => {
    expect(fromCrossref({ message: {} })).toBeNull();
    expect(fromCrossref(null)).toBeNull();
  });
});

describe("fromOpenAlex", () => {
  it("rebuilds the abstract and page range", () => {
    const m = fromOpenAlex({
      title: "Feedback loops",
      authorships: [{ author: { display_name: "Maya Rahman" } }],
      publication_year: 2021,
      doi: "https://doi.org/10.5555/XYZ",
      biblio: { volume: "3", first_page: "10", last_page: "19" },
      abstract_inverted_index: { loops: [1], Feedback: [0], matter: [2] },
      type: "article",
    });
    expect(m).toMatchObject({ doi: "10.5555/xyz", pages: "10-19", abstract: "Feedback loops matter", year: 2021, type: "journal_article" });
    expect(m?.authors).toEqual([{ given: "Maya", family: "Rahman" }]);
  });
});

describe("stripMarkup", () => {
  it("removes tags and decodes entities", () => {
    expect(stripMarkup("<p>A &lt;b&gt; &amp; C</p>")).toBe("A <b> & C");
    expect(stripMarkup("<br/>")).toBeNull();
  });
});
