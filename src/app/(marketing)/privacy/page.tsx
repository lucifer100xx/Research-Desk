import type { Metadata } from "next";
import { Prose } from "../prose";

export const metadata: Metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return (
    <Prose title="Privacy">
      <p>This page explains what ResearchDesk stores and who can see it.</p>
      <h2>What we store</h2>
      <ul>
        <li>Your account: email address, name, and the profile details you choose to add (institution, department, interests).</li>
        <li>Workspace content you and your team create: resources, files, notes, findings, tasks, comments and discussions.</li>
        <li>An activity record of research actions (for example, adding a resource or completing a review), used for contribution summaries.</li>
      </ul>
      <h2>Who can see it</h2>
      <ul>
        <li>Workspace content is visible only to members of that workspace, according to their role.</li>
        <li>Private notes are visible only to their author.</li>
        <li>Uploaded files are kept in private storage and served through short-lived signed links to members only.</li>
      </ul>
      <h2>AI and third parties</h2>
      <p>
        ResearchDesk does not send your research to AI providers. When you look up a DOI, the identifier is sent to public
        metadata services (Crossref or OpenAlex) to fetch bibliographic details.
      </p>
      <h2>Your choices</h2>
      <ul>
        <li>Export workspace data at any time from Reports &amp; Export: every member can download spreadsheets and reference files, and owners and team leaders can download a full backup.</li>
        <li>Delete your account from your account settings. Workspaces you own must be transferred or deleted first.</li>
      </ul>
    </Prose>
  );
}
