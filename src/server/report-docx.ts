import "server-only";
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeadingLevel,
  LevelFormat,
  LineRuleType,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import { WORKSPACE_TYPE_LABEL } from "@/lib/constants";
import { CITATION_STYLES } from "@/lib/citations";
import type { ReportData } from "@/server/report";
import { reportTitle } from "@/server/report-markdown";

// Word won't have the web fonts, so use faces every copy of Word ships with.
const HEADING_FONT = "Georgia";
const BODY_FONT = "Calibri";
const INK = "3D342E";
const HEADING = "593E31";
const MUTED = "8C7B70";
const LINE = "E5DCD0";
const HEADER_FILL = "F5F0E8";

/** Characters XML can't carry make Word refuse the whole file. */
const clean = (s: string | null | undefined) =>
  (s ?? "").replace(/\r\n/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "").trim();

/** One text block, keeping paragraphs and line breaks the author typed. */
function prose(text: string | null | undefined, opts: { italics?: boolean; color?: string; size?: number } = {}): Paragraph[] {
  const t = clean(text);
  if (!t) return [];
  return t.split(/\n{2,}/).map(
    (para) =>
      new Paragraph({
        spacing: { after: 120 },
        children: para.split("\n").map((line, i) => new TextRun({ text: line, break: i ? 1 : 0, italics: opts.italics, color: opts.color, size: opts.size })),
      }),
  );
}

const note = (text: string) => new Paragraph({ spacing: { after: 120 }, children: [new TextRun({ text, italics: true, color: MUTED })] });
const h = (text: string, level: (typeof HeadingLevel)[keyof typeof HeadingLevel]) => new Paragraph({ heading: level, children: [new TextRun(clean(text))] });
const bullet = (children: TextRun[]) => new Paragraph({ numbering: { reference: "bullets", level: 0 }, spacing: { after: 60 }, children });

function quoteBlock(text: string) {
  return new Paragraph({
    indent: { left: 720 },
    spacing: { before: 40, after: 100 },
    border: { left: { style: BorderStyle.SINGLE, size: 12, color: "D6C8B8", space: 8 } },
    children: clean(text)
      .split("\n")
      .map((line, i) => new TextRun({ text: line, italics: true, break: i ? 1 : 0, color: "5A4A40" })),
  });
}

function table(header: string[], rows: string[][], widths?: number[]) {
  const border = { style: BorderStyle.SINGLE, size: 4, color: LINE };
  const cell = (text: string, head = false, w?: number) =>
    new TableCell({
      width: w ? { size: w, type: WidthType.PERCENTAGE } : undefined,
      shading: head ? { type: ShadingType.CLEAR, fill: HEADER_FILL, color: "auto" } : undefined,
      margins: { top: 60, bottom: 60, left: 100, right: 100 },
      children: (clean(text) || "—").split("\n").map(
        (line) => new Paragraph({ children: [new TextRun({ text: line, bold: head, size: head ? 18 : 19, color: head ? HEADING : INK })] }),
      ),
    });
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border },
    rows: [
      new TableRow({ tableHeader: true, children: header.map((t, i) => cell(t, true, widths?.[i])) }),
      ...rows.map((r) => new TableRow({ cantSplit: true, children: r.map((t, i) => cell(t, false, widths?.[i])) })),
    ],
  });
}

const spacer = () => new Paragraph({ spacing: { after: 120 }, children: [] });

/** The report as a Word document. Mirrors the printable view and the Markdown export section for section. */
export async function reportToDocx(d: ReportData, meta: { author: string; generatedOn: string }): Promise<Buffer> {
  const w = d.workspace;
  const has = (s: string) => d.options.sections.includes(s as never);
  const styleLabel = CITATION_STYLES.find((s) => s.value === d.options.style)?.label ?? d.options.style;
  const title = reportTitle(d);
  const out: (Paragraph | Table)[] = [];

  out.push(new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: "RESEARCH REPORT", size: 17, color: MUTED, characterSpacing: 40 })] }));
  out.push(new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun(clean(title))] }));
  out.push(note(`Generated ${meta.generatedOn} by ${meta.author} from the ResearchDesk workspace "${w.name}".`));
  out.push(
    note(
      d.options.findings === "verified"
        ? "Only findings a reviewer has verified are included."
        : "Findings at every stage are included; each is labelled with its review status.",
    ),
  );

  if (has("overview")) {
    out.push(h("Overview", HeadingLevel.HEADING_1));
    const facts = [
      ["Type", WORKSPACE_TYPE_LABEL[w.type]],
      ["Institution", w.institution],
      ["Supervisor", w.supervisor_name],
      ["Started", w.start_date],
      ["Deadline", w.deadline],
    ].filter(([, v]) => v) as [string, string][];
    for (const [k, v] of facts) out.push(bullet([new TextRun({ text: `${k}: `, bold: true }), new TextRun(clean(v))]));
    out.push(...prose(w.description));
    if (w.objectives) out.push(h("Objectives", HeadingLevel.HEADING_2), ...prose(w.objectives));
  }

  if (has("questions")) {
    out.push(h("Research questions", HeadingLevel.HEADING_1));
    if (d.questions.length)
      d.questions.forEach((q) => out.push(new Paragraph({ numbering: { reference: "questions", level: 0 }, spacing: { after: 60 }, children: [new TextRun(clean(q.question))] })));
    else out.push(note("No research questions recorded."));
  }

  if (has("findings")) {
    out.push(h("Findings", HeadingLevel.HEADING_1));
    if (!d.findings.length) out.push(note(d.options.findings === "verified" ? "No verified findings yet." : "No findings yet."));
    d.findings.forEach((f, i) => {
      out.push(h(`${i + 1}. ${f.title}`, HeadingLevel.HEADING_2));
      const tags = [d.options.findings === "all" ? f.statusLabel : null, f.confidenceLabel, f.questions.length ? `Answers RQ${f.questions.join(", RQ")}` : null].filter(Boolean);
      out.push(note(tags.join(" · ")));
      out.push(...prose(f.body));
      for (const [label, list] of [["Supporting evidence", f.supporting], ["Contradicting evidence", f.contradicting]] as const) {
        if (!list.length) continue;
        out.push(new Paragraph({ spacing: { before: 120, after: 60 }, children: [new TextRun({ text: label, bold: true, color: HEADING })] }));
        for (const s of list) {
          const where = [s.page_ref ? `p. ${s.page_ref}` : null, s.section].filter(Boolean).join(", ");
          out.push(bullet([new TextRun(clean(`${s.label}${s.citation ? ` ${s.citation}` : ""}${where ? ` (${where})` : ""}`))]));
          if (s.quote) out.push(quoteBlock(s.quote));
        }
      }
      if (f.contradictory_evidence) {
        out.push(new Paragraph({ spacing: { before: 120, after: 60 }, children: [new TextRun({ text: "Notes on conflicting evidence", bold: true, color: HEADING })] }));
        out.push(...prose(f.contradictory_evidence));
      }
    });
  }

  if (has("literature")) {
    out.push(h("Literature review", HeadingLevel.HEADING_1));
    if (!d.literature.length) out.push(note("No papers have been included in the review yet."));
    else {
      out.push(...prose(`${d.literature.length} included paper${d.literature.length === 1 ? "" : "s"}.`));
      out.push(
        table(
          ["Paper", d.methodLabel, "Sample", "Main findings", "Limitations"],
          d.literature.map((l) => [
            `${l.title}${l.citation ? ` ${l.citation}` : l.year ? ` (${l.year})` : ""}`,
            l.methodology ?? "",
            l.sample ?? "",
            l.findings ?? "",
            l.limitations ?? "",
          ]),
          [24, 18, 12, 26, 20],
        ),
        spacer(),
      );
    }
  }

  if (has("gaps")) {
    out.push(h("Research gaps", HeadingLevel.HEADING_1));
    if (!d.gaps.length) out.push(note("No research gaps recorded."));
    for (const g of d.gaps)
      out.push(
        bullet([
          new TextRun({ text: clean(g.title), bold: true }),
          new TextRun(g.status === "addressed" ? " (addressed)" : ""),
          new TextRun(g.description ? `: ${clean(g.description).replace(/\n+/g, " ")}` : ""),
        ]),
      );
  }

  if (has("progress")) {
    out.push(h("Progress", HeadingLevel.HEADING_1));
    if (d.progress?.value != null)
      out.push(...prose(`${d.progress.value}% complete, ${d.progress.method === "milestones" ? "weighted by milestone" : "by completed tasks"}.`));
    else out.push(note("Progress isn't measurable yet: there are no tasks or completed milestones."));
    if (d.milestones.length)
      out.push(
        table(
          ["Milestone", "Due", "Status"],
          d.milestones.map((m) => [m.title, m.due_date ?? "—", m.completed_at ? `Done ${m.completed_at.slice(0, 10)}` : "Open"]),
          [56, 20, 24],
        ),
        spacer(),
      );
  }

  if (has("team")) {
    out.push(h("Team contributions", HeadingLevel.HEADING_1));
    out.push(note("Counts of recorded activity. They show who did what, not how much each piece of work was worth."));
    out.push(
      table(
        ["Member", "Role", "Sources", "Notes", "Findings (verified)", "Reviews", "Tasks done"],
        d.team.map((m) => [
          m.full_name || m.email?.split("@")[0] || "Member",
          m.role.replace("_", " "),
          String(m.resources_collected),
          String(m.notes_created),
          `${m.findings_submitted} (${m.findings_verified})`,
          String(m.reviews_completed),
          String(m.tasks_completed),
        ]),
      ),
      spacer(),
    );
  }

  if (has("references")) {
    out.push(h("References", HeadingLevel.HEADING_1));
    out.push(note(`${styleLabel}. Built only from the metadata stored for each source.`));
    if (!d.references.length) out.push(note("No sources are cited by the sections above."));
    for (const r of d.references)
      out.push(
        new Paragraph({
          // Hanging indent, as reference lists are usually set.
          indent: { left: 720, hanging: 720 },
          spacing: { after: 100 },
          children: [new TextRun(clean(r))],
        }),
      );
    if (d.unverifiedSources)
      out.push(note(`${d.unverifiedSources} of these sources ${d.unverifiedSources === 1 ? "has" : "have"} not been verified by a reviewer.`));
  }

  const doc = new Document({
    creator: meta.author,
    title,
    description: `Research report generated from the ResearchDesk workspace "${w.name}".`,
    styles: {
      default: {
        document: { run: { font: BODY_FONT, size: 22, color: INK }, paragraph: { spacing: { line: 288, lineRule: LineRuleType.AUTO } } },
        title: { run: { font: HEADING_FONT, size: 48, bold: true, color: HEADING }, paragraph: { spacing: { after: 160, line: 252, lineRule: LineRuleType.AUTO } } },
        heading1: { run: { font: HEADING_FONT, size: 32, bold: true, color: HEADING }, paragraph: { spacing: { before: 360, after: 140 }, keepNext: true } },
        heading2: { run: { font: HEADING_FONT, size: 26, bold: true, color: HEADING }, paragraph: { spacing: { before: 240, after: 100 }, keepNext: true } },
      },
    },
    numbering: {
      config: [
        {
          reference: "bullets",
          levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 400, hanging: 260 } } } }],
        },
        {
          reference: "questions",
          levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "RQ%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 640, hanging: 640 } } } }],
        },
      ],
    },
    sections: [
      {
        properties: { page: { margin: { top: 1020, bottom: 1020, left: 1080, right: 1080 } } },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ children: [clean(title), "  ·  ", PageNumber.CURRENT], size: 16, color: MUTED })],
              }),
            ],
          }),
        },
        children: out,
      },
    ],
  });
  return Packer.toBuffer(doc);
}
