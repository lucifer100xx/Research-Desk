import "server-only";
import { createClient } from "@/lib/supabase/server";
import { CITATION_STYLES, formatBibliography, formatInText, sortForBibliography, type CitableResource, type CitationStyle } from "@/lib/citations";
import { formatAuthors } from "@/lib/normalize";
import { LIT_FIELDS } from "@/lib/literature";
import { FINDING_STATUS, CONFIDENCE, type FindingStatus } from "@/lib/constants";

export const REPORT_SECTIONS = [
  { value: "overview", label: "Overview and objectives", hint: "Description, objectives, institution, dates." },
  { value: "questions", label: "Research questions" },
  { value: "findings", label: "Findings with evidence", hint: "Each finding with its supporting and contradicting sources." },
  { value: "literature", label: "Literature review summary", hint: "Included papers with method and main findings." },
  { value: "gaps", label: "Research gaps" },
  { value: "progress", label: "Progress and milestones" },
  { value: "team", label: "Team contributions" },
  { value: "references", label: "References" },
] as const;
export type ReportSection = (typeof REPORT_SECTIONS)[number]["value"];

export type ReportOptions = {
  sections: ReportSection[];
  findings: "verified" | "all";
  style: CitationStyle;
  title: string | null;
};

export function parseReportOptions(sp: Record<string, string | string[] | undefined>): ReportOptions {
  const list = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? v.split(",") : []);
  const valid = REPORT_SECTIONS.map((s) => s.value as string);
  const chosen = list(sp.s).filter((s) => valid.includes(s)) as ReportSection[];
  const style = CITATION_STYLES.some((s) => s.value === sp.style) ? (sp.style as CitationStyle) : "apa";
  const title = typeof sp.title === "string" && sp.title.trim() ? sp.title.trim().slice(0, 200) : null;
  return {
    sections: chosen.length ? REPORT_SECTIONS.map((s) => s.value).filter((v) => chosen.includes(v)) : REPORT_SECTIONS.map((s) => s.value),
    findings: sp.findings === "all" ? "all" : "verified",
    style,
    title,
  };
}

export function reportQuery(o: ReportOptions) {
  const q = new URLSearchParams();
  q.set("s", o.sections.join(","));
  q.set("findings", o.findings);
  q.set("style", o.style);
  if (o.title) q.set("title", o.title);
  return q.toString();
}

type Source = { kind: string; page_ref: string | null; section: string | null; quote: string | null; resourceId: string | null; citation: string | null; label: string };

/**
 * Everything a report needs, read as the signed-in user. Nothing here is invented:
 * empty sections stay empty, and only what the workspace holds is reported.
 */
export async function loadReport(workspaceId: string, o: ReportOptions) {
  const supabase = await createClient();
  const want = (s: ReportSection) => o.sections.includes(s);
  const { data: workspace } = await supabase.from("workspaces").select("*").eq("id", workspaceId).single();
  if (!workspace) throw new Error("Workspace not found");

  const statuses: FindingStatus[] = o.findings === "verified" ? ["verified"] : ["verified", "in_review", "submitted", "changes_requested", "draft"];
  const [questions, findings, lit, gaps, progress, milestones, team] = await Promise.all([
    supabase.from("research_questions").select("id, question").eq("workspace_id", workspaceId).order("position").order("created_at"),
    want("findings")
      ? supabase.from("findings").select("id, title, body, category, confidence, status, contradictory_evidence, verified_at, contributor_id, reviewer_id")
          .eq("workspace_id", workspaceId).in("status", statuses).order("created_at")
      : Promise.resolve({ data: [] }),
    want("literature")
      ? supabase.from("literature_reviews").select("id, resource_id, methodology, sample_size, main_findings, limitations, research_gaps, approved_at, resource:resources(title, authors, year, deleted_at)")
          .eq("workspace_id", workspaceId).eq("screening_status", "included").order("created_at")
      : Promise.resolve({ data: [] }),
    want("gaps") ? supabase.from("research_gaps").select("id, title, description, status").eq("workspace_id", workspaceId).neq("status", "dismissed").order("created_at") : Promise.resolve({ data: [] }),
    want("progress") ? supabase.rpc("workspace_progress", { p_workspace: workspaceId }) : Promise.resolve({ data: [] }),
    want("progress") ? supabase.from("milestones").select("id, title, due_date, completed_at, weight").eq("workspace_id", workspaceId).order("position") : Promise.resolve({ data: [] }),
    want("team") ? supabase.rpc("member_contributions", { p_workspace: workspaceId }) : Promise.resolve({ data: [] }),
  ]);

  const findingRows = findings.data ?? [];
  const findingIds = findingRows.map((f) => f.id);
  const [{ data: fSources }, { data: fQuestions }] = findingIds.length
    ? await Promise.all([
        supabase.from("finding_sources").select("finding_id, kind, page_ref, section, quote, resource_id, note_id").in("finding_id", findingIds).order("created_at"),
        supabase.from("finding_questions").select("finding_id, question_id").in("finding_id", findingIds),
      ])
    : [{ data: [] }, { data: [] }];

  const litRows = (lit.data ?? []).filter((l) => l.resource && !l.resource.deleted_at);
  const citedIds = new Set<string>([
    ...(want("findings") ? (fSources ?? []).flatMap((s) => (s.resource_id ? [s.resource_id] : [])) : []),
    ...(want("literature") ? litRows.map((l) => l.resource_id) : []),
  ]);
  const { data: citedRows } = citedIds.size
    ? await supabase.from("resources")
        .select("id, type, title, authors, year, journal, publisher, volume, issue, pages, doi, url, review_status, contributor_id, deleted_at")
        .in("id", [...citedIds])
    : { data: [] };
  const cited = sortForBibliography(((citedRows ?? []) as (CitableResource & { deleted_at: string | null; review_status: string })[]).filter((r) => !r.deleted_at));
  const citedMap = new Map(cited.map((r) => [r.id, r]));
  const position = new Map(cited.map((r, i) => [r.id, i + 1]));
  // IEEE cites by number, so in-text markers must match the reference list order.
  const cite = (r: CitableResource) => (o.style === "ieee" ? `[${position.get(r.id)}]` : formatInText(r, o.style));

  // Notes cited as evidence: RLS hides other people's private notes.
  const noteIds = (fSources ?? []).flatMap((s) => (s.note_id ? [s.note_id] : []));
  const { data: noteRows } = noteIds.length ? await supabase.from("notes").select("id, title").in("id", noteIds).is("deleted_at", null) : { data: [] };
  const noteTitle = new Map((noteRows ?? []).map((n) => [n.id, n.title]));

  const qIndex = new Map((questions.data ?? []).map((q, i) => [q.id, i + 1]));
  const findingsOut = findingRows.map((f) => {
    const sources: Source[] = (fSources ?? [])
      .filter((s) => s.finding_id === f.id)
      .map((s) => {
        const r = s.resource_id ? citedMap.get(s.resource_id) : undefined;
        return {
          kind: s.kind,
          page_ref: s.page_ref,
          section: s.section,
          quote: s.quote,
          resourceId: r?.id ?? null,
          citation: r ? cite(r) : null,
          label: r ? r.title : s.note_id ? (noteTitle.has(s.note_id) ? `Note: ${noteTitle.get(s.note_id)}` : "A private note") : "A removed source",
        };
      });
    return {
      ...f,
      statusLabel: FINDING_STATUS[f.status as FindingStatus].label,
      confidenceLabel: CONFIDENCE[f.confidence].label,
      questions: (fQuestions ?? []).filter((q) => q.finding_id === f.id).map((q) => qIndex.get(q.question_id)).filter((n): n is number => !!n).sort((a, b) => a - b),
      supporting: sources.filter((s) => s.kind === "supporting"),
      contradicting: sources.filter((s) => s.kind === "contradicting"),
    };
  });

  const methodField = LIT_FIELDS.find((x) => x.key === "methodology")?.label ?? "Method";
  const references = want("references") ? formatBibliography(cited, o.style, "text") : [];
  const p = (progress.data ?? [])[0] as { progress: number | null; method: string } | undefined;

  return {
    workspace,
    options: o,
    questions: questions.data ?? [],
    findings: want("findings") ? findingsOut : [],
    literature: litRows.map((l) => ({
      id: l.id,
      title: l.resource!.title,
      authors: formatAuthors(l.resource!.authors, 3),
      year: l.resource!.year,
      citation: citedMap.has(l.resource_id) ? cite(citedMap.get(l.resource_id)!) : null,
      methodology: l.methodology,
      sample: l.sample_size,
      findings: l.main_findings,
      limitations: l.limitations,
      approved: !!l.approved_at,
    })),
    methodLabel: methodField,
    gaps: gaps.data ?? [],
    progress: p ? { value: p.progress === null ? null : Math.round(Number(p.progress)), method: p.method } : null,
    milestones: milestones.data ?? [],
    team: ((team.data ?? []) as { user_id: string; full_name: string | null; email: string | null; role: string; resources_collected: number; notes_created: number; findings_submitted: number; findings_verified: number; reviews_completed: number; tasks_completed: number }[]),
    references,
    unverifiedSources: cited.filter((r) => r.review_status !== "verified").length,
  };
}

export type ReportData = Awaited<ReturnType<typeof loadReport>>;
