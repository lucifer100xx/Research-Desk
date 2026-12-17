/** Normalizes a DOI: strips resolver prefixes and "doi:" labels, lowercases. Returns null when it is not a DOI. */
export function normalizeDoi(input: string | null | undefined): string | null {
  if (!input) return null;
  let s = input.trim();
  try {
    s = decodeURIComponent(s);
  } catch {
    // keep raw
  }
  s = s.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").replace(/^doi:\s*/i, "").trim();
  const m = s.match(/10\.\d{4,9}\/\S+/);
  if (!m) return null;
  return m[0].replace(/[.,;]+$/, "").toLowerCase();
}

const TRACKING_PARAMS = /^(utm_\w+|fbclid|gclid|mc_cid|mc_eid|ref|ref_src|igshid|si)$/i;

/** Normalizes a URL for duplicate detection: lowercase host, no www, no hash, no tracking params, no trailing slash. */
export function normalizeUrl(input: string | null | undefined): string | null {
  if (!input) return null;
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const params = [...url.searchParams.entries()]
    .filter(([k]) => !TRACKING_PARAMS.test(k))
    .sort(([a], [b]) => a.localeCompare(b));
  const query = params.length ? "?" + new URLSearchParams(params).toString() : "";
  const path = url.pathname.replace(/\/+$/, "") || "";
  return `${host}${path}${query}`;
}

export function isSafeHttpUrl(input: string | null | undefined) {
  if (!input) return false;
  try {
    const u = new URL(input);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

export type Author = { given?: string; family?: string; literal?: string };

/** Parses "Chen, Wei; Kumar, A." or "Wei Chen and A. Kumar" into CSL-style author objects. */
export function parseAuthors(input: string | null | undefined): Author[] {
  if (!input?.trim()) return [];
  const chunks = input.includes(";")
    ? input.split(";")
    : input.split(/\s+and\s+|\n/i).flatMap((c) => (c.includes(",") && c.split(",").length > 2 ? c.split(",") : [c]));
  return chunks
    .map((c) => c.trim())
    .filter(Boolean)
    .map((c) => {
      if (c.includes(",")) {
        const [family, ...rest] = c.split(",");
        return { family: family.trim(), given: rest.join(",").trim() || undefined };
      }
      const parts = c.split(/\s+/);
      if (parts.length === 1) return { literal: parts[0] };
      return { given: parts.slice(0, -1).join(" "), family: parts[parts.length - 1] };
    });
}

export function formatAuthors(authors: unknown, max = 3): string {
  if (!Array.isArray(authors) || authors.length === 0) return "";
  const names = (authors as Author[]).map((a) =>
    a.literal ? a.literal : [a.family, a.given ? a.given.split(/\s+/).map((g) => g[0] + ".").join(" ") : ""].filter(Boolean).join(", "),
  );
  if (names.length <= max) return names.join("; ");
  return `${(authors as Author[])[0].family ?? names[0]} et al.`;
}

export function authorsToInput(authors: unknown): string {
  if (!Array.isArray(authors)) return "";
  return (authors as Author[])
    .map((a) => (a.literal ? a.literal : [a.family, a.given].filter(Boolean).join(", ")))
    .join("; ");
}
