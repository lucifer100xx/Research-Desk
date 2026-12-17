import "server-only";
import { Cite, plugins } from "@citation-js/core";
import "@citation-js/plugin-csl";
import "@citation-js/plugin-bibtex";
import "@citation-js/plugin-ris";
import * as styles from "./csl/styles.generated";
import type { Author } from "./normalize";
import type { ResourceType } from "./constants";

export const CITATION_STYLES = [
  { value: "apa", label: "APA (7th)" },
  { value: "ieee", label: "IEEE" },
  { value: "mla", label: "MLA (9th)" },
  { value: "chicago", label: "Chicago (author-date)" },
  { value: "harvard", label: "Harvard" },
] as const;
export type CitationStyle = (typeof CITATION_STYLES)[number]["value"];

let registered = false;
function register() {
  if (registered) return;
  const config = plugins.config.get("@csl") as { styles: { add: (name: string, xml: string) => void } };
  for (const s of CITATION_STYLES) config.styles.add(`rd-${s.value}`, styles[s.value]);
  registered = true;
}

export type CitableResource = {
  id: string;
  type: ResourceType;
  title: string;
  authors: unknown;
  year: number | null;
  journal: string | null;
  publisher: string | null;
  volume: string | null;
  issue: string | null;
  pages: string | null;
  doi: string | null;
  url: string | null;
  abstract?: string | null;
};

const CSL_TYPE: Partial<Record<ResourceType, string>> = {
  journal_article: "article-journal",
  paper: "article",
  pdf: "article",
  book: "book",
  report: "report",
  dataset: "dataset",
  spreadsheet: "dataset",
  website: "webpage",
  video: "motion_picture",
  audio: "song",
  code: "software",
  document: "document",
  image: "graphic",
};

/** CSL-JSON built only from fields we actually have. Nothing is filled in or guessed. */
export function toCsl(r: CitableResource) {
  const authors = Array.isArray(r.authors) ? (r.authors as Author[]) : [];
  return {
    id: r.id,
    // A paper with a journal is cited as a journal article ("Journal, 12(3)") rather than "In Journal".
    type: (r.type === "paper" || r.type === "pdf") && r.journal ? "article-journal" : (CSL_TYPE[r.type] ?? "document"),
    title: r.title,
    ...(authors.length ? { author: authors.map((a) => (a.literal ? { literal: a.literal } : { given: a.given, family: a.family })) } : {}),
    ...(r.year ? { issued: { "date-parts": [[r.year]] } } : {}),
    ...(r.journal ? { "container-title": r.journal } : {}),
    ...(r.publisher ? { publisher: r.publisher } : {}),
    ...(r.volume ? { volume: r.volume } : {}),
    ...(r.issue ? { issue: r.issue } : {}),
    ...(r.pages ? { page: r.pages } : {}),
    ...(r.doi ? { DOI: r.doi } : {}),
    ...(r.url ? { URL: r.url } : {}),
  };
}

export function missingFields(r: CitableResource): string[] {
  const missing: string[] = [];
  if (!Array.isArray(r.authors) || r.authors.length === 0) missing.push("authors");
  if (!r.year) missing.push("year");
  if ((r.type === "journal_article" || r.type === "paper") && !r.journal) missing.push("journal");
  if ((r.type === "book" || r.type === "report") && !r.publisher) missing.push("publisher");
  if (r.type === "journal_article" && !r.doi && !r.volume) missing.push("volume or DOI");
  if ((r.type === "website" || r.type === "video") && !r.url) missing.push("URL");
  return missing;
}

export function formatBibliography(resources: CitableResource[], style: CitationStyle, format: "text" | "html" = "text"): string[] {
  register();
  return resources.map((r, i) => {
    try {
      const out = String(new Cite(toCsl(r)).format("bibliography", { format, template: `rd-${style}`, lang: "en-US" })).trim();
      // Items are formatted one at a time, so number IEEE entries by their position in the list.
      return style === "ieee" ? out.replace(/\[1\]/, `[${i + 1}]`) : out;
    } catch {
      return r.title;
    }
  });
}

export function formatInText(r: CitableResource, style: CitationStyle): string {
  register();
  try {
    return String(new Cite(toCsl(r)).format("citation", { format: "text", template: `rd-${style}`, lang: "en-US" } as never)).trim();
  } catch {
    return "";
  }
}

export function toBibtex(resources: CitableResource[]): string {
  return String(new Cite(resources.map(toCsl)).format("bibtex", { format: "text" }));
}

export function toRis(resources: CitableResource[]): string {
  return String(new Cite(resources.map(toCsl)).format("ris", { format: "text" }));
}

type CslItem = {
  type?: string;
  title?: string;
  author?: { given?: string; family?: string; literal?: string }[];
  issued?: { "date-parts"?: (number | string)[][] };
  "container-title"?: string;
  publisher?: string;
  volume?: string | number;
  issue?: string | number;
  page?: string;
  DOI?: string;
  URL?: string;
  abstract?: string;
};

const FROM_CSL: Record<string, ResourceType> = {
  "article-journal": "journal_article",
  article: "paper",
  "paper-conference": "paper",
  book: "book",
  chapter: "book",
  report: "report",
  dataset: "dataset",
  webpage: "website",
  "post-weblog": "website",
  software: "code",
  thesis: "document",
};

/** Parses BibTeX or RIS text into resource fields. Throws if the text can't be parsed. */
export function parseReferences(text: string) {
  const data = new Cite(text).data as CslItem[];
  return data
    .filter((d) => d.title)
    .map((d) => {
      const year = Number(d.issued?.["date-parts"]?.[0]?.[0]);
      return {
        type: FROM_CSL[d.type ?? ""] ?? "paper",
        title: String(d.title).slice(0, 500),
        authors: (d.author ?? []).map((a) => (a.family ? { given: a.given, family: a.family } : { literal: a.literal ?? "" })).filter((a) => a.family || a.literal),
        year: Number.isInteger(year) && year > 999 && year < 2201 ? year : null,
        journal: d["container-title"] ?? null,
        publisher: d.publisher ?? null,
        volume: d.volume != null ? String(d.volume) : null,
        issue: d.issue != null ? String(d.issue) : null,
        pages: d.page ?? null,
        doi: d.DOI ?? null,
        url: d.URL ?? null,
        abstract: d.abstract ?? null,
      };
    });
}

/** Alphabetical by first author's family name (or title when there is no author), then year. */
export function sortForBibliography<T extends CitableResource>(resources: T[]): T[] {
  const key = (r: T) => {
    const a = Array.isArray(r.authors) ? (r.authors as Author[])[0] : undefined;
    return (a?.family || a?.literal || r.title).toLocaleLowerCase();
  };
  return [...resources].sort((x, y) => key(x).localeCompare(key(y)) || (x.year ?? 0) - (y.year ?? 0) || x.title.localeCompare(y.title));
}
