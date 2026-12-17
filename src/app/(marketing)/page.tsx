import Link from "next/link";
import {
  BookOpen, CheckCircle2, ClipboardList, FileSearch, FileText, GitCompareArrows, Lightbulb, Lock, MessagesSquare,
  NotebookPen, Quote, ShieldCheck, Sparkles, Users, UserCheck, GraduationCap, FlaskConical, Eye, ArrowRight, History,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { NotebookIllustration, LeafSprig, BooksIllustration } from "@/components/illustrations";

const features = [
  { icon: BookOpen, title: "A library with provenance", body: "Papers, PDFs, links, datasets and notes in one place. Every item records who collected it, when, and why it matters." },
  { icon: ShieldCheck, title: "Verification you can trace", body: "Resources and findings move from collected to verified through named reviewers. The full review history stays attached." },
  { icon: Lightbulb, title: "Findings tied to evidence", body: "Turn reading into structured findings with the exact source, page and quotation behind each claim." },
  { icon: GitCompareArrows, title: "Literature review matrix", body: "Compare papers side by side on method, sample, results and limitations. Screen papers in or out with reasons." },
  { icon: ClipboardList, title: "Tasks that fit research", body: "A Kanban board, list and calendar for the team, with supervisor approval where work needs a second pair of eyes." },
  { icon: NotebookPen, title: "Research notes", body: "A notebook-style editor with tables, checklists, equations and links to sources. Autosaves, keeps versions, never silently overwrites." },
  { icon: Quote, title: "Citations, done properly", body: "APA, IEEE, MLA, Chicago and Harvard from real metadata. Import and export BibTeX and RIS. Missing fields are flagged, never invented." },
  { icon: FileText, title: "Reports and export", body: "Contribution reports, verified findings, literature tables and full workspace backups in formats you can hand in." },
];

const steps = [
  { title: "Create a workspace", body: "One per thesis, project or assignment. Add your research questions and deadline." },
  { title: "Invite your team", body: "Researchers, team leaders, supervisors and viewers each get the access their role needs." },
  { title: "Collect with context", body: "Add a DOI, link or file. Say why it's relevant and which question it answers." },
  { title: "Review and verify", body: "Reviewers check sources and approve, request changes or reject, with comments on record." },
  { title: "Write it up", body: "Pull verified findings, citations and literature tables into your report." },
];

const faqs = [
  { q: "Who can see my workspace?", a: "Only the people you invite. Workspaces are private by default, and every request is checked against your role in the database itself, not just in the interface." },
  { q: "Does ResearchDesk use AI on my research?", a: "Not by default. The whole product works without AI. If AI features are enabled later, they will ask for your permission before any private document is sent to an external provider, and nothing AI-generated is ever marked as verified automatically." },
  { q: "How is individual contribution measured?", a: "By what people actually did: resources collected, notes, findings, reviews and tasks, each with links to the work itself. Quantity and review outcomes are shown separately, because more items doesn't mean better research." },
  { q: "Can supervisors use it?", a: "Yes. A supervisor role can read the whole workspace, verify evidence, approve literature reviews and tasks, and leave formal feedback, without being able to change the team's content." },
  { q: "Can I take my data with me?", a: "Yes. Export resources, citations (BibTeX and RIS), findings and literature tables, or download a full JSON backup of a workspace at any time." },
  { q: "Does it support Bengali?", a: "The interface can be switched to Bengali in settings, and Bengali text displays with a proper Bengali typeface throughout your notes and resources." },
];

export default function LandingPage() {
  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-14 md:grid-cols-[1.1fr_1fr] md:pt-20">
          <div>
            <p className="eyebrow">Your research workspace</p>
            <h1 className="mt-3 text-[42px] font-semibold leading-[1.08] sm:text-[56px]">Ideas grow together.</h1>
            <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-ink/85">
              ResearchDesk is a shared desk for research teams. Collect papers and data, record who found what and why it matters,
              check the evidence together, and turn it into something you can hand in.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link href="/sign-up">
                  Get started <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="secondary">
                <Link href="/sign-in">Sign in</Link>
              </Button>
            </div>
            <p className="mt-4 text-[13px] text-muted">Collect. Collaborate. Discover.</p>
          </div>
          <div className="relative">
            <div className="absolute -left-6 -top-8 h-56 w-56 rounded-full bg-peach-soft" aria-hidden="true" />
            <NotebookIllustration className="relative mx-auto w-full max-w-md" />
            <LeafSprig className="absolute -bottom-2 right-4 w-16 opacity-80" />
          </div>
        </div>
      </section>

      {/* Product preview */}
      <section aria-labelledby="preview-heading" className="mx-auto max-w-6xl px-5">
        <h2 id="preview-heading" className="sr-only">Product preview</h2>
        <div className="overflow-hidden rounded-2xl border border-line bg-card shadow-[0_20px_60px_-30px_rgb(89_62_49/0.35)]">
          <div className="flex items-center gap-2 border-b border-line bg-sidebar px-4 py-2.5">
            <span className="size-2.5 rounded-full bg-[#E3B8A3]" />
            <span className="size-2.5 rounded-full bg-[#E9D3A6]" />
            <span className="size-2.5 rounded-full bg-[#C3CBB0]" />
            <span className="ml-3 text-[12px] text-muted">Research Library · illustrative preview</span>
          </div>
          <div className="grid md:grid-cols-[200px_1fr]">
            <aside className="hidden border-r border-line bg-sidebar p-4 text-[13px] md:block">
              {["Overview", "Research Library", "Tasks", "Research Notes", "Literature Review", "Findings", "Team Members", "Reports"].map((l, i) => (
                <div key={l} className={`mb-1 rounded-md px-2.5 py-1.5 ${i === 1 ? "bg-peach-soft font-medium text-heading" : "text-ink/80"}`}>{l}</div>
              ))}
            </aside>
            <div className="p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-serif text-xl font-semibold text-heading">Research Library</p>
                  <p className="text-[12.5px] text-muted">All collected resources for your research.</p>
                </div>
                <span className="rounded-lg bg-primary px-3 py-1.5 text-[12.5px] font-medium text-white">+ Add Resource</span>
              </div>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-[13px]">
                  <thead className="text-[11px] uppercase tracking-wider text-muted">
                    <tr className="border-b border-line">
                      <th className="py-2 font-medium">Title</th><th className="font-medium">Type</th><th className="font-medium">Added by</th><th className="font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ["AI in Higher Education: A Review", "PDF", "Pranto", "sage", "Verified"],
                      ["Student Engagement Survey Dataset", "CSV", "Sarah", "peach", "Pending"],
                      ["Machine Learning in Classrooms", "PDF", "Nabil", "lavender", "In Review"],
                      ["UNESCO Education Report", "Link", "Alex", "sage", "Verified"],
                    ].map(([t, ty, by, tone, st]) => (
                      <tr key={t} className="border-b border-line/70">
                        <td className="py-2.5 text-ink">{t}</td>
                        <td><Badge tone="peach">{ty}</Badge></td>
                        <td className="text-ink/80">{by}</td>
                        <td><Badge tone={tone as "sage"}>{st}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Identity */}
      <section className="mx-auto max-w-4xl px-5 py-20 text-center">
        <p className="eyebrow">What makes it different</p>
        <p className="mt-4 font-serif text-[26px] leading-snug text-heading sm:text-[32px]">
          Who collected what, why it matters, what evidence supports it, and who verified it.
        </p>
        <div className="mt-8 grid gap-3 text-left sm:grid-cols-4">
          {[
            { icon: UserCheck, t: "Who collected it", b: "Recorded automatically, can't be edited away." },
            { icon: Sparkles, t: "Why it matters", b: "A reason and research question for every item." },
            { icon: FileSearch, t: "What supports it", b: "Findings link to the page and quote." },
            { icon: CheckCircle2, t: "Who verified it", b: "Named reviewers and a full review history." },
          ].map(({ icon: Icon, t, b }) => (
            <div key={t} className="rounded-xl border border-line bg-card p-4">
              <Icon className="size-5 text-primary" />
              <p className="mt-2 text-[14px] font-semibold text-heading">{t}</p>
              <p className="mt-1 text-[13px] text-muted">{b}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section id="features" className="border-y border-line bg-sidebar/60 py-20">
        <div className="mx-auto max-w-6xl px-5">
          <p className="eyebrow">Features</p>
          <h2 className="mt-2 text-[32px] font-semibold">Everything a research project actually needs</h2>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {features.map(({ icon: Icon, title, body }) => (
              <div key={title} className="rounded-xl border border-line bg-card p-5">
                <span className="inline-flex size-9 items-center justify-center rounded-lg bg-peach-soft text-primary">
                  <Icon className="size-[18px]" />
                </span>
                <h3 className="mt-3 text-[16px] font-semibold">{title}</h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="mx-auto max-w-6xl px-5 py-20">
        <p className="eyebrow">How it works</p>
        <h2 className="mt-2 text-[32px] font-semibold">From first source to final report</h2>
        <ol className="mt-10 grid gap-4 md:grid-cols-5">
          {steps.map((s, i) => (
            <li key={s.title} className="relative rounded-xl border border-line bg-card p-5">
              <span className="font-serif text-[28px] font-semibold text-primary/70">{i + 1}</span>
              <h3 className="mt-1 text-[15.5px] font-semibold">{s.title}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Use cases */}
      <section id="use-cases" className="border-y border-line bg-sidebar/60 py-20">
        <div className="mx-auto max-w-6xl px-5">
          <p className="eyebrow">Who it's for</p>
          <h2 className="mt-2 text-[32px] font-semibold">Built for the way research groups work</h2>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {[
              { icon: GraduationCap, t: "Students and thesis groups", b: "Split the reading, keep track of who's doing what, and see your whole literature review in one table before the deadline sneaks up." },
              { icon: FlaskConical, t: "Researchers and labs", b: "Keep sources, datasets and findings connected, with a record of how each claim was checked. Export clean citations when it's time to write." },
              { icon: Eye, t: "Supervisors", b: "See progress at a glance, verify evidence, approve chapters of work and leave feedback, across every group you supervise." },
            ].map(({ icon: Icon, t, b }) => (
              <div key={t} className="rounded-xl border border-line bg-card p-6">
                <Icon className="size-6 text-primary" />
                <h3 className="mt-3 text-[18px] font-semibold">{t}</h3>
                <p className="mt-2 text-[14px] leading-relaxed text-muted">{b}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Collaboration */}
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-20 md:grid-cols-2">
        <div>
          <p className="eyebrow">Team collaboration</p>
          <h2 className="mt-2 text-[32px] font-semibold">Work together without losing track</h2>
          <ul className="mt-6 space-y-4 text-[14.5px]">
            {[
              { icon: Users, t: "Clear roles", b: "Owner, team leader, researcher, supervisor and viewer, enforced on the server." },
              { icon: MessagesSquare, t: "Discussions in context", b: "Channels for the team, threads on every resource and finding, @mentions that reach people." },
              { icon: History, t: "Activity you can trust", b: "Contributions are logged as they happen, so progress reports write themselves." },
            ].map(({ icon: Icon, t, b }) => (
              <li key={t} className="flex gap-3">
                <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-sage-soft text-sage-ink"><Icon className="size-4" /></span>
                <span><span className="font-semibold text-heading">{t}.</span> <span className="text-muted">{b}</span></span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl border border-line bg-card p-5">
          <p className="text-[12px] font-semibold uppercase tracking-wider text-muted">Review history · illustrative</p>
          <ol className="mt-4 space-y-4 border-l border-line pl-5 text-[13.5px]">
            {[
              ["Sarah", "added this paper", "Explains why it answers RQ2"],
              ["Sarah", "requested a review", ""],
              ["Dr. Rahman", "requested changes", "Please check the sample size on p. 7"],
              ["Sarah", "updated key findings", ""],
              ["Dr. Rahman", "verified it", "Source and figures check out"],
            ].map(([who, what, note], i) => (
              <li key={i} className="relative">
                <span className="absolute -left-[26px] top-1 size-2.5 rounded-full border-2 border-card bg-primary" />
                <span className="font-medium text-heading">{who}</span> <span className="text-ink/85">{what}</span>
                {note ? <p className="mt-0.5 text-[12.5px] text-muted">“{note}”</p> : null}
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Security */}
      <section id="security" className="border-y border-line bg-sidebar/60 py-20">
        <div className="mx-auto max-w-6xl px-5">
          <p className="eyebrow">Privacy and security</p>
          <h2 className="mt-2 text-[32px] font-semibold">Your research stays yours</h2>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {[
              { icon: Lock, t: "Private by default", b: "Workspaces are visible only to members. Access rules are enforced by the database on every request, including search and file downloads." },
              { icon: ShieldCheck, t: "Private file storage", b: "Uploaded files live in private storage. Downloads use short-lived signed links issued only to members." },
              { icon: Sparkles, t: "No AI without consent", b: "ResearchDesk is fully usable without AI. Any future AI feature asks before sending private research to an outside provider." },
            ].map(({ icon: Icon, t, b }) => (
              <div key={t} className="rounded-xl border border-line bg-card p-6">
                <Icon className="size-6 text-primary" />
                <h3 className="mt-3 text-[17px] font-semibold">{t}</h3>
                <p className="mt-2 text-[14px] leading-relaxed text-muted">{b}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-3xl px-5 py-20">
        <p className="eyebrow text-center">FAQ</p>
        <h2 className="mt-2 text-center text-[32px] font-semibold">Questions people ask</h2>
        <div className="mt-8 divide-y divide-line rounded-xl border border-line bg-card">
          {faqs.map((f) => (
            <details key={f.q} className="group px-5 py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium text-heading">
                {f.q}
                <span className="text-primary transition-transform group-open:rotate-45" aria-hidden="true">+</span>
              </summary>
              <p className="mt-2 text-[14px] leading-relaxed text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-6xl px-5 pb-20">
        <div className="flex flex-col items-center gap-6 rounded-2xl border border-line bg-peach-soft/60 px-6 py-12 text-center md:flex-row md:text-left">
          <BooksIllustration className="w-40 shrink-0" />
          <div className="flex-1">
            <h2 className="text-[28px] font-semibold">Start your research desk</h2>
            <p className="mt-2 text-[15px] text-muted">Create a workspace, invite your group, and add your first source in a few minutes.</p>
          </div>
          <Button asChild size="lg">
            <Link href="/sign-up">Get started</Link>
          </Button>
        </div>
      </section>
    </>
  );
}
