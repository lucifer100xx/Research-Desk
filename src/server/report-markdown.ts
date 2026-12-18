import "server-only";
import { WORKSPACE_TYPE_LABEL } from "@/lib/constants";
import { CITATION_STYLES } from "@/lib/citations";
import type { ReportData } from "@/server/report";

const esc = (s: string | null | undefined) => (s ?? "").replace(/\r\n/g, "\n").trim();
const quote = (s: string) => s.split("\n").map((l) => `> ${l}`).join("\n");

export function reportTitle(d: ReportData) {
  return d.options.title ?? `${d.workspace.name}: research report`;
}

/** The report as Markdown. Mirrors the printable view section for section. */
export function reportToMarkdown(d: ReportData, meta: { author: string; generatedOn: string }) {
  const w = d.workspace;
  const has = (s: string) => d.options.sections.includes(s as never);
  const out: string[] = [];
  const styleLabel = CITATION_STYLES.find((s) => s.value === d.options.style)?.label ?? d.options.style;

  out.push(`# ${reportTitle(d)}`, "");
  out.push(`Generated ${meta.generatedOn} by ${meta.author} from the ResearchDesk workspace "${w.name}".`);
  out.push(
    d.options.findings === "verified"
      ? "Only findings a reviewer has verified are included."
      : "Findings at every stage are included; each is labelled with its review status.",
    "",
  );

  if (has("overview")) {
    out.push("## Overview", "");
    const facts = [
      ["Type", WORKSPACE_TYPE_LABEL[w.type]],
      ["Institution", w.institution],
      ["Supervisor", w.supervisor_name],
      ["Started", w.start_date],
      ["Deadline", w.deadline],
    ].filter(([, v]) => v);
    for (const [k, v] of facts) out.push(`- **${k}:** ${v}`);
    if (facts.length) out.push("");
    if (w.description) out.push(esc(w.description), "");
    if (w.objectives) out.push("### Objectives", "", esc(w.objectives), "");
  }

  if (has("questions")) {
    out.push("## Research questions", "");
    if (d.questions.length) d.questions.forEach((q, i) => out.push(`${i + 1}. ${esc(q.question)}`));
    else out.push("_No research questions recorded._");
    out.push("");
  }

  if (has("findings")) {
    out.push("## Findings", "");
    if (!d.findings.length) out.push(d.options.findings === "verified" ? "_No verified findings yet._" : "_No findings yet._", "");
    d.findings.forEach((f, i) => {
      out.push(`### ${i + 1}. ${esc(f.title)}`, "");
      const tags = [d.options.findings === "all" ? f.statusLabel : null, f.confidenceLabel, f.questions.length ? `Answers RQ${f.questions.join(", RQ")}` : null].filter(Boolean);
      out.push(`_${tags.join(" · ")}_`, "");
      if (f.body) out.push(esc(f.body), "");
      for (const [label, list] of [["Supporting evidence", f.supporting], ["Contradicting evidence", f.contradicting]] as const) {
        if (!list.length) continue;
        out.push(`**${label}**`, "");
        for (const s of list) {
          const where = [s.page_ref ? `p. ${s.page_ref}` : null, s.section].filter(Boolean).join(", ");
          out.push(`- ${s.label}${s.citation ? ` ${s.citation}` : ""}${where ? ` (${where})` : ""}`);
          if (s.quote) out.push("", quote(esc(s.quote)).replace(/^/gm, "  "), "");
        }
        out.push("");
      }
      if (f.contradictory_evidence) out.push("**Notes on conflicting evidence**", "", esc(f.contradictory_evidence), "");
    });
  }

  if (has("literature")) {
    out.push("## Literature review", "");
    if (!d.literature.length) out.push("_No papers have been included in the review yet._", "");
    else {
      out.push(`${d.literature.length} included paper${d.literature.length === 1 ? "" : "s"}.`, "");
      out.push(`| Paper | ${d.methodLabel} | Sample | Main findings | Limitations |`, "|---|---|---|---|---|");
      const cell = (s: string | null | undefined) => esc(s).replace(/\|/g, "\\|").replace(/\n+/g, " ") || "—";
      for (const l of d.literature) {
        const paper = `${l.title}${l.citation ? ` ${l.citation}` : l.year ? ` (${l.year})` : ""}`;
        out.push(`| ${cell(paper)} | ${cell(l.methodology)} | ${cell(l.sample)} | ${cell(l.findings)} | ${cell(l.limitations)} |`);
      }
      out.push("");
    }
  }

  if (has("gaps")) {
    out.push("## Research gaps", "");
    if (!d.gaps.length) out.push("_No research gaps recorded._");
    for (const g of d.gaps) out.push(`- **${esc(g.title)}**${g.status === "addressed" ? " (addressed)" : ""}${g.description ? `: ${esc(g.description).replace(/\n+/g, " ")}` : ""}`);
    out.push("");
  }

  if (has("progress")) {
    out.push("## Progress", "");
    if (d.progress?.value != null) {
      out.push(`${d.progress.value}% complete, ${d.progress.method === "milestones" ? "weighted by milestone" : "by completed tasks"}.`, "");
    } else out.push("_Progress isn't measurable yet: there are no tasks or completed milestones._", "");
    if (d.milestones.length) {
      out.push("| Milestone | Due | Status |", "|---|---|---|");
      for (const m of d.milestones) out.push(`| ${esc(m.title)} | ${m.due_date ?? "—"} | ${m.completed_at ? `Done ${m.completed_at.slice(0, 10)}` : "Open"} |`);
      out.push("");
    }
  }

  if (has("team")) {
    out.push("## Team contributions", "");
    out.push("Counts of recorded activity. They show who did what, not how much each piece of work was worth.", "");
    out.push("| Member | Role | Sources | Notes | Findings (verified) | Reviews | Tasks done |", "|---|---|---|---|---|---|---|");
    for (const m of d.team) {
      out.push(`| ${m.full_name || m.email?.split("@")[0] || "Member"} | ${m.role.replace("_", " ")} | ${m.resources_collected} | ${m.notes_created} | ${m.findings_submitted} (${m.findings_verified}) | ${m.reviews_completed} | ${m.tasks_completed} |`);
    }
    out.push("");
  }

  if (has("references")) {
    out.push(`## References`, "", `_${styleLabel}. Built only from the metadata stored for each source._`, "");
    if (!d.references.length) out.push("_No sources are cited by the sections above._");
    for (const r of d.references) out.push(d.options.style === "ieee" ? r : `- ${r}`);
    out.push("");
    if (d.unverifiedSources) out.push(`_${d.unverifiedSources} of these sources ${d.unverifiedSources === 1 ? "has" : "have"} not been verified by a reviewer._`, "");
  }

  return out.join("\n").replace(/\n{3,}/g, "\n\n");
}
