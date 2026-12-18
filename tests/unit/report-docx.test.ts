import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { parseReportOptions, type ReportData } from "@/server/report";
import { reportToDocx } from "@/server/report-docx";

const data = {
  workspace: {
    name: "AI in Higher Education", type: "thesis", institution: null, supervisor_name: null,
    start_date: null, deadline: null, description: "Line one\nline two\n\nSecond paragraph", objectives: null,
  } as ReportData["workspace"],
  options: parseReportOptions({ findings: "all" }),
  questions: [{ id: "q1", question: "শিক্ষার্থীরা কীভাবে এআই টিউটর ব্যবহার করে?" }],
  findings: [
    {
      id: "f1", title: "Engagement rose \u0007 sharply", body: "Weekly logins doubled.", statusLabel: "Verified", confidenceLabel: "High confidence",
      questions: [1], contradictory_evidence: null,
      supporting: [{ label: "Pilot study", citation: "(Chen, 2024)", page_ref: "4", section: null, quote: "Logins doubled <in> week two & three." }],
      contradicting: [],
    },
  ],
  literature: [],
  methodLabel: "Methodology",
  gaps: [],
  progress: { value: 40, method: "tasks" },
  milestones: [],
  team: [],
  references: ["Chen, W. (2024). Pilot study. Journal of Learning."],
  unverifiedSources: 1,
} as unknown as ReportData;

describe("reportToDocx", () => {
  it("produces a valid Word package with the report's text", async () => {
    const buf = await reportToDocx(data, { author: "Maya Rahman", generatedOn: "2026-12-18" });
    const files = unzipSync(new Uint8Array(buf));
    expect(files["[Content_Types].xml"]).toBeDefined();
    const xml = strFromU8(files["word/document.xml"]);
    // Control characters are stripped, markup in quotes is escaped, Bengali survives.
    expect(xml).not.toMatch(/[\u0000-\u0008]/);
    expect(xml).toContain("Engagement rose  sharply");
    expect(xml).toContain("Logins doubled &lt;in&gt; week two &amp; three.");
    expect(xml).toContain("শিক্ষার্থীরা");
    expect(xml).toContain("40% complete, by completed tasks.");
    expect(xml).toContain("1 of these sources has not been verified by a reviewer.");
  });
});
