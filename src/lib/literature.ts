// Fields of a literature review entry, in the order they appear in the matrix,
// the entry editor, comparisons and exports.
export const LIT_FIELDS = [
  { key: "objective", label: "Objective", long: true },
  { key: "research_questions", label: "Research questions", long: true },
  { key: "methodology", label: "Methodology", long: true },
  { key: "sample_size", label: "Sample", long: false },
  { key: "dataset", label: "Dataset", long: false },
  { key: "evaluation_metrics", label: "Evaluation metrics", long: false },
  { key: "main_findings", label: "Main findings", long: true },
  { key: "strengths", label: "Strengths", long: true },
  { key: "weaknesses", label: "Weaknesses", long: true },
  { key: "limitations", label: "Limitations", long: true },
  { key: "research_gaps", label: "Research gaps", long: true },
  { key: "supporting_pages", label: "Supporting pages", long: false },
] as const;

export type LitFieldKey = (typeof LIT_FIELDS)[number]["key"];

/** Columns shown in the matrix by default; the rest are one click away in the entry. */
export const MATRIX_FIELDS: LitFieldKey[] = ["objective", "methodology", "sample_size", "main_findings", "limitations", "research_gaps"];

export const RELEVANCE = {
  high: { label: "High relevance", short: "High", tone: "sage" },
  medium: { label: "Medium relevance", short: "Medium", tone: "peach" },
  low: { label: "Low relevance", short: "Low", tone: "neutral" },
} as const;

export const EXCLUSION_REASONS = [
  "Out of scope for the research questions",
  "Wrong population or setting",
  "Wrong study design",
  "Not peer reviewed",
  "Duplicate of another source",
  "Full text not available",
  "Published outside the date range",
  "Language not covered",
];

export const GAP_STATUS = {
  open: { label: "Open", tone: "peach" },
  addressed: { label: "Addressed", tone: "sage" },
  dismissed: { label: "Dismissed", tone: "neutral" },
} as const;

/** Custom column values live in `custom` jsonb keyed by column id. */
export function customValue(custom: unknown, columnId: string): string {
  if (custom && typeof custom === "object" && !Array.isArray(custom)) {
    const v = (custom as Record<string, unknown>)[columnId];
    return typeof v === "string" ? v : "";
  }
  return "";
}
