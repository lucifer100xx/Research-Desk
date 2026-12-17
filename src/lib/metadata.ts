import type { Author } from "./normalize";
import type { ResourceType } from "./constants";

export type ImportedMetadata = {
  title: string;
  authors: Author[];
  year: number | null;
  journal: string | null;
  publisher: string | null;
  volume: string | null;
  issue: string | null;
  pages: string | null;
  doi: string | null;
  url: string | null;
  abstract: string | null;
  type: ResourceType;
  source: "crossref" | "openalex";
};

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

export function stripMarkup(s: string | null | undefined) {
  if (!s) return null;
  return s
    .replace(/<jats:title>.*?<\/jats:title>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim() || null;
}

function crossrefType(t: string | undefined): ResourceType {
  switch (t) {
    case "journal-article": return "journal_article";
    case "book": case "monograph": case "edited-book": case "reference-book": return "book";
    case "book-chapter": return "book";
    case "report": case "report-component": return "report";
    case "dataset": return "dataset";
    case "posted-content": case "proceedings-article": return "paper";
    default: return "paper";
  }
}

// Crossref /works/{doi} response → our fields. Only fields Crossref actually returns are filled.
export function fromCrossref(json: unknown): ImportedMetadata | null {
  const m = (json as { message?: Record<string, unknown> })?.message;
  if (!m) return null;
  const title = str((m.title as string[] | undefined)?.[0]);
  if (!title) return null;
  const authors = ((m.author as { given?: string; family?: string; name?: string }[] | undefined) ?? []).map((a) =>
    a.family ? { given: a.given, family: a.family } : { literal: a.name ?? "" },
  ).filter((a) => a.family || a.literal);
  const dateParts =
    (m.issued as { "date-parts"?: number[][] } | undefined)?.["date-parts"]?.[0] ??
    (m["published-print"] as { "date-parts"?: number[][] } | undefined)?.["date-parts"]?.[0] ??
    (m["published-online"] as { "date-parts"?: number[][] } | undefined)?.["date-parts"]?.[0];
  return {
    title: stripMarkup(title)!,
    authors,
    year: dateParts?.[0] && Number.isInteger(dateParts[0]) ? dateParts[0] : null,
    journal: str((m["container-title"] as string[] | undefined)?.[0]),
    publisher: str(m.publisher),
    volume: str(m.volume),
    issue: str(m.issue),
    pages: str(m.page),
    doi: str(m.DOI)?.toLowerCase() ?? null,
    url: str(m.URL),
    abstract: stripMarkup(str(m.abstract)),
    type: crossrefType(str(m.type) ?? undefined),
    source: "crossref",
  };
}

function rebuildAbstract(index: Record<string, number[]> | null | undefined) {
  if (!index) return null;
  const words: string[] = [];
  for (const [word, positions] of Object.entries(index)) for (const p of positions) words[p] = word;
  const text = words.filter(Boolean).join(" ").trim();
  return text || null;
}

export function fromOpenAlex(json: unknown): ImportedMetadata | null {
  const w = json as Record<string, unknown> | null;
  const title = str(w?.title) ?? str(w?.display_name);
  if (!w || !title) return null;
  const authors = ((w.authorships as { author?: { display_name?: string } }[] | undefined) ?? [])
    .map((a) => a.author?.display_name?.trim())
    .filter((n): n is string => !!n)
    .map((name) => {
      const parts = name.split(/\s+/);
      return parts.length > 1 ? { given: parts.slice(0, -1).join(" "), family: parts[parts.length - 1] } : { literal: name };
    });
  const biblio = (w.biblio ?? {}) as { volume?: string; issue?: string; first_page?: string; last_page?: string };
  const source = (w.primary_location as { source?: { display_name?: string; host_organization_name?: string } } | undefined)?.source;
  const doi = str(w.doi)?.replace(/^https?:\/\/doi\.org\//i, "").toLowerCase() ?? null;
  const t = str(w.type);
  return {
    title,
    authors,
    year: typeof w.publication_year === "number" ? w.publication_year : null,
    journal: str(source?.display_name),
    publisher: str(source?.host_organization_name),
    volume: str(biblio.volume),
    issue: str(biblio.issue),
    pages: biblio.first_page ? (biblio.last_page && biblio.last_page !== biblio.first_page ? `${biblio.first_page}-${biblio.last_page}` : biblio.first_page) : null,
    doi,
    url: doi ? `https://doi.org/${doi}` : null,
    abstract: rebuildAbstract(w.abstract_inverted_index as Record<string, number[]> | undefined),
    type: t === "article" ? "journal_article" : t === "book" || t === "book-chapter" ? "book" : t === "dataset" ? "dataset" : t === "report" ? "report" : "paper",
    source: "openalex",
  };
}
