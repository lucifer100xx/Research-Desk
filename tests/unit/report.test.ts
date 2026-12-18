import { describe, expect, it } from "vitest";
import { parseReportOptions, reportQuery, REPORT_SECTIONS, type ReportData } from "@/server/report";
import { reportToMarkdown } from "@/server/report-markdown";

describe("parseReportOptions", () => {
  it("defaults to every section, verified findings and APA", () => {
    const o = parseReportOptions({});
    expect(o.sections).toEqual(REPORT_SECTIONS.map((s) => s.value));
    expect(o).toMatchObject({ findings: "verified", style: "apa", title: null });
  });

  it("accepts repeated and comma-separated sections, in canonical order", () => {
    expect(parseReportOptions({ s: ["references", "overview"] }).sections).toEqual(["overview", "references"]);
    expect(parseReportOptions({ s: "findings,bogus,questions" }).sections).toEqual(["questions", "findings"]);
  });

  it("ignores unknown styles and trims titles", () => {
    const o = parseReportOptions({ style: "vancouver", title: "  Interim  ", findings: "all" });
    expect(o).toMatchObject({ style: "apa", title: "Interim", findings: "all" });
  });

  it("round-trips through the query string", () => {
    const o = parseReportOptions({ s: "overview,gaps", style: "ieee", findings: "all", title: "Draft" });
    expect(parseReportOptions(Object.fromEntries(new URLSearchParams(reportQuery(o))))).toEqual(o);
  });
});

function fixture(over: Partial<ReportData> = {}): ReportData {
  return {
    workspace: {
      name: "AI in Higher Education", type: "thesis", institution: "North Valley University", supervisor_name: null,
      start_date: "2026-09-01", deadline: null, description: "How students use AI tutors.", objectives: null,
    } as ReportData["workspace"],
    options: parseReportOptions({}),
    questions: [{ id: "q1", question: "How does AI tutoring affect engagement?" }],
    findings: [],
    literature: [],
    methodLabel: "Methodology",
    gaps: [],
    progress: null,
    milestones: [],
    team: [],
    references: [],
    unverifiedSources: 0,
    ...over,
  };
}

describe("reportToMarkdown", () => {
  const meta = { author: "Maya Rahman", generatedOn: "2026-12-18" };

  it("says when a section is empty instead of filling it", () => {
    const md = reportToMarkdown(fixture(), meta);
    expect(md).toContain("_No verified findings yet._");
    expect(md).toContain("_No papers have been included in the review yet._");
    expect(md).toContain("_Progress isn't measurable yet");
    expect(md).toContain("_No sources are cited by the sections above._");
    expect(md).not.toContain("Supervisor:");
  });

  it("writes findings with their evidence and quotes", () => {
    const md = reportToMarkdown(
      fixture({
        findings: [
          {
            id: "f1", title: "Use peaks before exams", body: "Tutor sessions doubled in exam weeks.", status: "verified", statusLabel: "Verified",
            confidence: "high", confidenceLabel: "High confidence", category: null, contradictory_evidence: null, verified_at: "2026-12-01",
            contributor_id: null, reviewer_id: null, questions: [1],
            supporting: [{ kind: "supporting", page_ref: "12", section: null, quote: "Usage rose sharply", resourceId: "r1", citation: "(Chen, 2023)", label: "AI tutors" }],
            contradicting: [],
          },
        ] as ReportData["findings"],
        references: ["Chen, W. (2023). AI tutors."],
      }),
      meta,
    );
    expect(md).toContain("### 1. Use peaks before exams");
    expect(md).toContain("High confidence · Answers RQ1");
    expect(md).toContain("- AI tutors (Chen, 2023) (p. 12)");
    expect(md).toContain("> Usage rose sharply");
    expect(md).toContain("- Chen, W. (2023). AI tutors.");
  });

  it("escapes pipes in the literature table", () => {
    const md = reportToMarkdown(
      fixture({
        literature: [{ id: "l1", title: "A | B", authors: "", year: 2020, citation: null, methodology: "Survey\nn=40", sample: null, findings: null, limitations: null, approved: true }],
      }),
      meta,
    );
    expect(md).toContain("| A \\| B (2020) | Survey n=40 | — | — | — |");
  });

  it("only prints the chosen sections", () => {
    const md = reportToMarkdown(fixture({ options: parseReportOptions({ s: "questions" }) }), meta);
    expect(md).toContain("## Research questions");
    expect(md).not.toContain("## Overview");
    expect(md).not.toContain("## References");
  });
});
