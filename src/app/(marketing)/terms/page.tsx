import type { Metadata } from "next";
import { Prose } from "../prose";

export const metadata: Metadata = { title: "Terms" };

export default function TermsPage() {
  return (
    <Prose title="Terms of use">
      <p>By using ResearchDesk you agree to these terms.</p>
      <h2>Your content</h2>
      <p>
        You keep ownership of what you upload and write. You're responsible for having the right to store and share the files
        you add, including copyrighted papers, and for following your institution's research and data policies.
      </p>
      <h2>Your workspace</h2>
      <p>
        Workspace owners decide who is invited and what role they have. Owners and team leaders can remove members and manage
        content in their workspace.
      </p>
      <h2>Acceptable use</h2>
      <ul>
        <li>Don't use ResearchDesk to store or share content you aren't allowed to.</li>
        <li>Don't try to access workspaces you haven't been invited to.</li>
        <li>Don't upload malware or attempt to disrupt the service.</li>
      </ul>
      <h2>No warranty</h2>
      <p>ResearchDesk is provided as is. Keep your own backups of important work; the export tools are there for that.</p>
    </Prose>
  );
}
