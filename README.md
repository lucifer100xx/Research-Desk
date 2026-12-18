# ResearchDesk

**Collect. Collaborate. Discover.**

ResearchDesk is a shared workspace for research teams: student thesis groups, lab projects, market research, case studies. You collect sources in one library, read and annotate them together, write notes and findings that point back to their evidence, and get a supervisor to verify the work before it goes into a report.

It's built so the evidence trail stays intact. Every finding links to the sources behind it. Nothing gets marked verified without a person deciding so. Citations come only from metadata someone actually entered or imported. Progress comes only from real tasks and milestones.

## What's in it

| Area | What you can do |
|---|---|
| **Library** | 15 source types (papers, PDFs, datasets, links, video, code…). Full bibliographic metadata, folders, tags, stars, pins, bulk actions, trash with restore. DOI lookup through Crossref and OpenAlex. Duplicate detection by DOI, URL and file hash. Private file storage. |
| **Reading** | In-app PDF reader (PDF.js) with select-to-quote into a finding. Highlights in four colours with margin notes, shared with the team live or kept private. CSV, TSV, XLSX and JSON previews with column statistics. |
| **Notes** | Rich-text editor (Tiptap) where several people can type at once, with live cursors and presence. Autosave merges clashing saves instead of overwriting, plus version history, private or shared visibility, comments and @mentions. |
| **Literature review** | Review matrix, side-by-side comparison, screening with required exclusion reasons, custom columns, a research-gap tracker, CSV export. |
| **Findings** | Claims with supporting and contradicting evidence (source, page, quote), confidence, links to research questions. Draft → Submitted → In Review → Verified / Changes requested / Rejected. |
| **Knowledge Graph** | Questions, sources, findings, notes, tasks and gaps drawn as a map of the links your team actually made (nothing inferred). Filter by type, focus on one item's neighbourhood, search, pan and zoom, and a table view of every link. Respects private notes. |
| **Review** | Sources, findings, literature entries and tasks go through the same review functions. Change requests and rejections need a reason. Self-review is off unless the owner allows it. Supervisors get a cross-workspace review queue. |
| **Tasks** | Kanban with drag and drop (plus keyboard and menu alternatives), list and calendar views, subtasks, checklists, assignees, linked sources, approval before completion. |
| **Team** | Invite by email or expiring link. Five roles, ownership transfer, member pages with contribution summaries. |
| **Discussions** | Channels with realtime messages, threads, mentions, pinned messages and decisions, an Announcements channel. |
| **Timeline** | Eight default milestones you can edit, with weights. Progress comes from milestone weights or task completion, and the page says which. |
| **Citations** | APA, IEEE, MLA, Chicago and Harvard. Copy or download text, BibTeX or RIS. Import BibTeX/RIS. Flags sources missing the metadata a citation needs. |
| **Reports & Export** | Report builder with a print-ready preview (save as PDF), plus Word (.docx) and Markdown downloads. CSV exports for literature, findings, tasks and library. Full JSON backup for owners and team leaders. |
| **Search** | Ctrl/Cmd+K across sources, notes, findings, tasks and messages, filtered by permissions in the database. |
| **Everything else** | Notifications with per-type preferences, light and dark themes, English and Bengali interface (switch from the account menu or the sign-in page; dates and numbers follow the language), two-factor sign-in (authenticator app), installable as a PWA, responsive down to phones. |

## Stack

Next.js 16 (App Router, TypeScript strict), Tailwind CSS 4, Radix primitives, Lucide icons, Supabase (Postgres, Auth, private Storage, Realtime), Tiptap 3 with Yjs, PDF.js, Recharts, d3-force, citation-js, docx, Zod, Vitest and Playwright. The database schema lives in version-controlled SQL migrations.

## Getting started

You need Node.js 22 or newer and Docker (for the local Supabase stack).

```bash
npm install
npm run db:start          # starts Postgres, Auth, Storage, Realtime and Mailpit in Docker
cp .env.example .env.local
```

`db:start` prints an anon key and a service-role key. Put them in `.env.local` as `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY`. Then:

```bash
npm run dev               # http://localhost:3000
```

Sign up, and the confirmation email lands in Mailpit at http://127.0.0.1:54324. Onboarding walks you through your profile, a first workspace, research questions and invitations.

### Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | yes | Supabase API URL. Locally `http://127.0.0.1:54321`. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | Public anon key. Every query runs under row-level security. |
| `SUPABASE_SERVICE_ROLE_KEY` | for account deletion | Server-only. Used only to delete a user's auth record. Never expose it to the browser. |
| `NEXT_PUBLIC_SITE_URL` | yes | Public URL of the app, used in invitation links and auth redirects. |
| `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED` | no | Set to `true` once Google is configured as a provider in Supabase Auth. |
| `RESEND_API_KEY`, `EMAIL_FROM` | no | Sends invitation emails. Without them, the app shows invite links for you to copy. |
| `METADATA_CONTACT_EMAIL` | no | Contact address for the Crossref and OpenAlex polite pools. |
| `NEXT_PUBLIC_CONTACT_EMAIL` | no | Address shown on the Contact page. |

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Develop, build, serve the production build. |
| `npm run typecheck`, `npm run lint` | TypeScript and ESLint. |
| `npm test` | Unit tests (Vitest). No database needed. |
| `npm run test:rls` | Permission tests against the local database, signed in as real users. |
| `npm run test:e2e` | Playwright browser tests. Starts `npm run dev` if nothing is running on port 3000. |
| `npm run db:reset` | Rebuilds the local database from the migrations. This deletes all local data and users. |
| `npm run db:types` | Regenerates `src/lib/supabase/database.types.ts` from the local schema. |

If your installed Chromium doesn't match the Playwright package version, point the tests at it with `PLAYWRIGHT_CHROMIUM_PATH=/path/to/chromium`. To test a deployed or production build, set `E2E_BASE_URL`.

## How it's put together

```
src/
  app/
    (marketing)/       public pages: landing, about, privacy, terms, contact
    (auth)/            sign in, sign up, MFA, password reset
    (app)/             signed-in app: dashboard, settings, supervisor queue
      w/[workspaceId]/ one folder per workspace section
  components/          UI by feature (library, notes, findings, review, …) plus ui/ primitives
  server/
    actions/           server actions: every write goes through these
    session.ts         cached user, profile and workspace context
    report.ts, review-queue.ts, citation-scope.ts
  lib/                 pure helpers: citations, normalisation, CSV, i18n, permissions
  proxy.ts             session refresh, sign-in and MFA gating
supabase/migrations/   schema, RLS policies, triggers and RPCs, in order
tests/unit, tests/rls, tests/e2e
```

### Security model

Postgres is the source of truth for who can do what. The UI hides buttons people can't use, but the database enforces it either way.

- **Row-level security on every table.** Membership checks run through `SECURITY DEFINER` helpers in a separate `app` schema (`app.is_member`, `app.can_edit`, `app.can_manage`, `app.can_review`). Archived workspaces fail `can_edit`, so they're read-only for everyone.
- **Review status can't be set directly.** `request_review` and `submit_review` are the only paths. Triggers reject any other change to review columns, block self-verification unless the owner allows it, and require a reason for change requests and rejections. Every decision is written to `reviews`.
- **Sensitive columns are guarded.** Ownership changes go through `transfer_ownership`, roles through `set_member_role`, and only the owner can archive a workspace or change the self-review policy.
- **Private notes stay private**: in queries, version history, search results, activity logs and exports.
- **Files** live in a private bucket under `{workspace_id}/…`, and storage policies check membership on that prefix.
- **Invitations** store only a hash of the token, and nobody can insert one directly.
- **Realtime** subscriptions join with the user's access token, so RLS applies to live updates too.
- **Live note editing** runs on private Realtime channels. Policies on `realtime.messages` let anyone who can read a note listen and only people who can edit it send changes; other people's private notes and other workspaces are refused at join. The channel only relays edits: the notes table stays the record, and each save carries the merged Yjs state so a missed message can't lose work. Restoring an old version starts a fresh shared document, so stale copies can't merge old text back in.
- **The service-role key** is used in exactly one place: deleting the auth user when someone deletes their account.

### Roles

| | Owner | Team Leader | Researcher | Supervisor | Viewer |
|---|:-:|:-:|:-:|:-:|:-:|
| Read the workspace | ✓ | ✓ | ✓ | ✓ | ✓ |
| Add sources, notes, findings, tasks | ✓ | ✓ | ✓ | | |
| Comment and discuss | ✓ | ✓ | ✓ | ✓ | |
| Review and verify | ✓ | ✓ | | ✓ | |
| Invite members, change settings | ✓ | ✓ | | | |
| Full workspace backup | ✓ | ✓ | | | |
| Archive, delete, transfer ownership, self-review policy | ✓ | | | | |

## Deploying

1. Create a Supabase project, then `npx supabase link --project-ref <ref>` and `npx supabase db push` to apply the migrations.
2. In Supabase Auth, set the site URL and redirect URLs to your domain. Configure SMTP so confirmation and reset emails come from you. Copy the email templates in `supabase/templates/` if you want the same wording.
3. Optional: enable Google as a provider and set `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=true`.
4. Deadline reminders run daily through `pg_cron` when the extension is available. If it isn't, schedule `select app.notify_due_tasks();` some other way.
5. Deploy the Next.js app anywhere that runs Node (Vercel, a container, a VM) with the environment variables above. Serve it over HTTPS so it can be installed as an app.

## Status

### Done

Everything in the "What's in it" table is built and covered by tests where it matters: 66 unit tests, 20 database permission tests, and Playwright flows for sign-up through collecting sources, supervisor verification into a report, and the phone layout. The production build passes typecheck and lint with no warnings.

### Not built yet

Honest gaps, roughly in order of usefulness:

- **AI assistant.** Not included. The app works fully without one, and the privacy page says research isn't sent to AI providers. If one is added, it needs explicit per-workspace consent before sending any private content, and it must never mark anything verified. The `profiles.ai_consent` column is already there for this.
- **Bengali translation** covers the app shell, sign-in and sign-up, the overview, the library, every page heading, status labels and the activity feed. Forms, dialogs, detail pages and server messages (validation errors, notification text, exports) are still English. Strings live in `src/lib/i18n/`, and a unit test fails if the Bengali dictionary misses a key or a `{slot}`.
- **Offline use.** The service worker only shows an offline notice. It deliberately caches no research data, since that may sit on a shared computer.

### Before a public launch

The Privacy and Terms pages are plain-language drafts written alongside the code. Have them reviewed by someone qualified in your jurisdiction, especially for student data, data retention and where your Supabase project is hosted.
