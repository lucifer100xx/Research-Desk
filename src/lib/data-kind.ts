export type DataKind = "csv" | "tsv" | "json" | "xlsx" | "text";

/** Which in-browser preview a file gets, by extension first, then MIME type. */
export function dataKindFor(name: string, mime?: string | null): DataKind | null {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  if (ext === "csv" || mime === "text/csv") return "csv";
  if (ext === "tsv") return "tsv";
  if (ext === "json" || mime === "application/json") return "json";
  if (ext === "xlsx") return "xlsx";
  if (["txt", "md"].includes(ext) || mime?.startsWith("text/")) return "text";
  return null;
}
