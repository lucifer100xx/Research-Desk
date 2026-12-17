import type { Metadata } from "next";
import { Prose } from "../prose";

export const metadata: Metadata = { title: "About" };

export default function AboutPage() {
  return (
    <Prose title="About ResearchDesk">
      <p>
        Research is collaborative, but the tools usually aren't. Sources end up scattered across chat threads, shared drives and
        reference managers, and by the time a report is due nobody remembers who found what, or whether anyone actually checked it.
      </p>
      <p>
        ResearchDesk keeps the whole picture in one place. Every resource records who collected it and why it matters. Findings
        point back to the page and quote that support them. Reviewers verify evidence on the record, and the team can see its
        progress without anyone keeping a spreadsheet of who did what.
      </p>
      <h2>What we care about</h2>
      <ul>
        <li>Provenance over volume: knowing where a claim came from matters more than how many PDFs you saved.</li>
        <li>Honest numbers: progress and contribution figures come from real records, never estimates.</li>
        <li>Human judgment: nothing is marked as verified unless a person verified it.</li>
        <li>Privacy: your workspace is visible only to the people you invite.</li>
      </ul>
    </Prose>
  );
}
