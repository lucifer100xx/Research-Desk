"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, Copy, Loader2, Plus, Trash2, Mail } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { WORKSPACE_TYPES } from "@/lib/constants";
import { ROLE_LABEL } from "@/lib/permissions";
import { NotebookIllustration } from "@/components/illustrations";
import {
  acceptInvitation, addResearchQuestions, updateWorkspace, completeOnboarding, createInvitations, createWorkspace, respondToInvitation, updateProfile,
  type InviteResult,
} from "@/server/actions/workspace";

type Invitation = { id: string; workspace_name: string; role: string; inviter_name: string | null };
const STEPS = ["Your profile", "Workspace", "Research focus", "Invite team", "Start collecting"];

export function OnboardingFlow({
  profile,
  invitations,
}: {
  profile: { full_name: string; institution: string; department: string; research_interests: string[] };
  invitations: Invitation[];
}) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [pending, start] = useTransition();
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [joined, setJoined] = useState(false);

  const [p, setP] = useState({ ...profile, interests: profile.research_interests.join(", ") });
  const [mode, setMode] = useState<"create" | "join">(invitations.length ? "join" : "create");
  const [ws, setWs] = useState({ name: "", type: "thesis", description: "", deadline: "" });
  const [token, setToken] = useState("");
  const [objectives, setObjectives] = useState("");
  const [questions, setQuestions] = useState<string[]>([""]);
  const [invites, setInvites] = useState<{ email: string; role: "researcher" | "team_leader" | "supervisor" | "viewer" }[]>([{ email: "", role: "researcher" }]);
  const [links, setLinks] = useState<InviteResult[]>([]);

  function run(fn: () => Promise<void>) {
    start(async () => {
      try {
        await fn();
      } catch {
        toast.error("Something went wrong. Try again.");
      }
    });
  }

  const saveProfile = () =>
    run(async () => {
      const res = await updateProfile({ full_name: p.full_name, institution: p.institution, department: p.department, research_interests: p.interests });
      if (!res.ok) return setErrors(res.fieldErrors ?? { full_name: [res.error] });
      setErrors({});
      setStep(1);
    });

  const saveWorkspace = () =>
    run(async () => {
      if (mode === "join") {
        const res = await acceptInvitation(token);
        if (!res.ok) return setErrors({ token: [res.error] });
        setWorkspaceId(res.data.workspaceId);
        setJoined(true);
        setStep(4);
        return;
      }
      const res = await createWorkspace({ name: ws.name, type: ws.type as "thesis", description: ws.description, deadline: ws.deadline || null });
      if (!res.ok) return setErrors(res.fieldErrors ?? { name: [res.error] });
      setErrors({});
      setWorkspaceId(res.data.id);
      setStep(2);
    });

  const acceptPending = (id: string) =>
    run(async () => {
      const res = await respondToInvitation(id, true);
      if (!res.ok) return void toast.error(res.error);
      setWorkspaceId(res.data.workspaceId);
      setJoined(true);
      setStep(4);
    });

  const saveFocus = () =>
    run(async () => {
      if (!workspaceId) return;
      if (objectives.trim()) {
        await updateWorkspace(workspaceId, { objectives });
      }
      const res = await addResearchQuestions(workspaceId, questions);
      if (!res.ok) return void toast.error(res.error);
      setStep(3);
    });

  const sendInvites = () =>
    run(async () => {
      if (!workspaceId) return;
      const list = invites.filter((i) => i.email.trim());
      if (!list.length) return setStep(4);
      const res = await createInvitations(workspaceId, list);
      if (!res.ok) return void toast.error(res.error);
      setLinks(res.data);
    });

  const finish = (href: string) =>
    run(async () => {
      await completeOnboarding();
      router.push(href);
    });

  return (
    <div>
      <ol className="mb-8 flex flex-wrap items-center gap-2 text-[12.5px]" aria-label="Setup progress">
        {STEPS.map((s, i) => (
          <li key={s} className="flex items-center gap-2">
            <span
              className={cn(
                "inline-flex size-6 items-center justify-center rounded-full border text-[11.5px] font-semibold",
                i < step ? "border-primary bg-primary text-white" : i === step ? "border-primary text-primary" : "border-line text-muted",
              )}
              aria-current={i === step ? "step" : undefined}
            >
              {i < step ? <Check className="size-3.5" /> : i + 1}
            </span>
            <span className={cn("hidden sm:inline", i === step ? "font-medium text-heading" : "text-muted")}>{s}</span>
            {i < STEPS.length - 1 ? <span className="mx-1 h-px w-5 bg-line" aria-hidden="true" /> : null}
          </li>
        ))}
      </ol>

      <Card className="p-6 sm:p-8">
        {step === 0 && (
          <div className="space-y-4">
            <div>
              <p className="eyebrow">Welcome to ResearchDesk</p>
              <h1 className="mt-2 text-[28px] font-semibold">Tell your team who you are</h1>
              <p className="mt-1 text-[14px] text-muted">This shows next to everything you collect and review.</p>
            </div>
            <Field label="Full name" htmlFor="full_name" error={errors.full_name}>
              <Input id="full_name" value={p.full_name} onChange={(e) => setP({ ...p, full_name: e.target.value })} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Institution" htmlFor="institution">
                <Input id="institution" placeholder="University or organization" value={p.institution} onChange={(e) => setP({ ...p, institution: e.target.value })} />
              </Field>
              <Field label="Department" htmlFor="department">
                <Input id="department" value={p.department} onChange={(e) => setP({ ...p, department: e.target.value })} />
              </Field>
            </div>
            <Field label="Research interests" htmlFor="interests" hint="Separate with commas.">
              <Input id="interests" placeholder="e.g. educational technology, learning analytics" value={p.interests} onChange={(e) => setP({ ...p, interests: e.target.value })} />
            </Field>
            <div className="flex justify-end pt-2">
              <Button onClick={saveProfile} disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : null} Continue</Button>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-5">
            <div>
              <h1 className="text-[28px] font-semibold">Set up your first research project</h1>
              <p className="mt-1 text-[14px] text-muted">A workspace holds one project: its sources, notes, tasks and team.</p>
            </div>
            <div className="inline-flex rounded-lg border border-line bg-card-muted p-0.5 text-[13px]" role="tablist">
              {(["create", "join"] as const).map((m) => (
                <button key={m} role="tab" aria-selected={mode === m} type="button" onClick={() => setMode(m)}
                  className={cn("rounded-md px-3 py-1.5", mode === m ? "bg-card font-medium text-heading shadow-sm" : "text-muted")}>
                  {m === "create" ? "Create a workspace" : "Join with an invitation"}
                </button>
              ))}
            </div>
            {mode === "create" ? (
              <div className="space-y-4">
                <Field label="Project name" htmlFor="ws-name" error={errors.name}>
                  <Input id="ws-name" placeholder="e.g. AI in Higher Education" value={ws.name} onChange={(e) => setWs({ ...ws, name: e.target.value })} />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Type" htmlFor="ws-type">
                    <Select id="ws-type" value={ws.type} onChange={(e) => setWs({ ...ws, type: e.target.value })}>
                      {WORKSPACE_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                    </Select>
                  </Field>
                  <Field label="Deadline" htmlFor="ws-deadline" hint="Optional">
                    <Input id="ws-deadline" type="date" value={ws.deadline} onChange={(e) => setWs({ ...ws, deadline: e.target.value })} />
                  </Field>
                </div>
                <Field label="Short description" htmlFor="ws-desc" hint="Optional">
                  <Textarea id="ws-desc" value={ws.description} onChange={(e) => setWs({ ...ws, description: e.target.value })} />
                </Field>
              </div>
            ) : (
              <div className="space-y-4">
                {invitations.length ? (
                  <div className="space-y-2">
                    <p className="text-[13px] font-medium text-heading">Invitations for your email</p>
                    {invitations.map((inv) => (
                      <div key={inv.id} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-bg px-3 py-2.5">
                        <div className="min-w-0">
                          <p className="truncate text-[14px] font-medium text-heading">{inv.workspace_name}</p>
                          <p className="text-[12.5px] text-muted">{inv.inviter_name ?? "Someone"} · {ROLE_LABEL[inv.role as keyof typeof ROLE_LABEL]}</p>
                        </div>
                        <Button size="sm" onClick={() => acceptPending(inv.id)} disabled={pending}>Join</Button>
                      </div>
                    ))}
                  </div>
                ) : null}
                <Field label="Invitation link" htmlFor="token" error={errors.token} hint="Paste the link someone shared with you.">
                  <Input id="token" placeholder="https://…/invite/…" value={token} onChange={(e) => setToken(e.target.value)} />
                </Field>
              </div>
            )}
            <div className="flex justify-between pt-2">
              <Button variant="ghost" onClick={() => setStep(0)}>Back</Button>
              <Button onClick={saveWorkspace} disabled={pending || (mode === "join" && !token.trim())}>
                {pending ? <Loader2 className="animate-spin" /> : null} {mode === "create" ? "Create workspace" : "Join workspace"}
              </Button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <div>
              <h1 className="text-[28px] font-semibold">What are you trying to find out?</h1>
              <p className="mt-1 text-[14px] text-muted">Research questions let your team link each source to the question it answers. You can change these later.</p>
            </div>
            <Field label="Research objectives" htmlFor="objectives" hint="Optional">
              <Textarea id="objectives" rows={3} value={objectives} onChange={(e) => setObjectives(e.target.value)} />
            </Field>
            <div>
              <p className="mb-1.5 text-[13px] font-medium text-heading">Research questions</p>
              <div className="space-y-2">
                {questions.map((q, i) => (
                  <div key={i} className="flex gap-2">
                    <span className="mt-2 w-9 shrink-0 text-[12.5px] font-semibold text-primary">RQ{i + 1}</span>
                    <Input value={q} onChange={(e) => setQuestions(questions.map((x, j) => (j === i ? e.target.value : x)))} placeholder="e.g. How does AI tutoring affect student engagement?" />
                    {questions.length > 1 ? (
                      <Button variant="ghost" size="icon" aria-label="Remove question" onClick={() => setQuestions(questions.filter((_, j) => j !== i))}><Trash2 /></Button>
                    ) : null}
                  </div>
                ))}
              </div>
              {questions.length < 8 ? (
                <Button variant="ghost" size="sm" className="mt-2" onClick={() => setQuestions([...questions, ""])}><Plus /> Add question</Button>
              ) : null}
            </div>
            <div className="flex justify-between pt-2">
              <Button variant="ghost" onClick={() => setStep(3)}>Skip for now</Button>
              <Button onClick={saveFocus} disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : null} Continue</Button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <div>
              <h1 className="text-[28px] font-semibold">Invite your team</h1>
              <p className="mt-1 text-[14px] text-muted">Each invitation link works for that email address and expires in 7 days.</p>
            </div>
            {links.length ? (
              <div className="space-y-2">
                {links.map((l) => (
                  <div key={l.link} className="rounded-lg border border-line bg-bg px-3 py-2.5">
                    <p className="flex items-center gap-1.5 text-[13.5px] font-medium text-heading">
                      <Mail className="size-3.5 text-muted" /> {l.email}
                      <span className="text-[12px] font-normal text-muted">{l.emailed ? "· email sent" : "· share this link"}</span>
                    </p>
                    <div className="mt-1.5 flex gap-2">
                      <Input readOnly value={l.link} className="text-[12.5px]" onFocus={(e) => e.currentTarget.select()} />
                      <Button variant="secondary" size="icon" aria-label="Copy link" onClick={() => { void navigator.clipboard.writeText(l.link); toast.success("Link copied"); }}><Copy /></Button>
                    </div>
                  </div>
                ))}
                <div className="flex justify-end pt-2"><Button onClick={() => setStep(4)}>Continue</Button></div>
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  {invites.map((inv, i) => (
                    <div key={i} className="flex gap-2">
                      <Input type="email" placeholder="colleague@university.edu" value={inv.email} onChange={(e) => setInvites(invites.map((x, j) => (j === i ? { ...x, email: e.target.value } : x)))} aria-label="Email" />
                      <Select className="w-40" value={inv.role} aria-label="Role" onChange={(e) => setInvites(invites.map((x, j) => (j === i ? { ...x, role: e.target.value as typeof inv.role } : x)))}>
                        {(["researcher", "team_leader", "supervisor", "viewer"] as const).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                      </Select>
                    </div>
                  ))}
                </div>
                <Button variant="ghost" size="sm" onClick={() => setInvites([...invites, { email: "", role: "researcher" }])}><Plus /> Add another</Button>
                <div className="flex justify-between pt-2">
                  <Button variant="ghost" onClick={() => setStep(4)}>Skip for now</Button>
                  <Button onClick={sendInvites} disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : null} Create invitations</Button>
                </div>
              </>
            )}
          </div>
        )}

        {step === 4 && workspaceId && (
          <div className="flex flex-col items-center py-4 text-center">
            <NotebookIllustration className="w-64" />
            <h1 className="mt-4 text-[28px] font-semibold">{joined ? "You're in." : "Your workspace is ready."}</h1>
            <p className="mt-2 max-w-md text-[14.5px] text-muted">
              Start by adding a paper, link or file. Say why it matters, and your team will see who collected it.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Button size="lg" onClick={() => finish(`/w/${workspaceId}/library/new`)} disabled={pending}>Add your first resource</Button>
              <Button size="lg" variant="secondary" onClick={() => finish(`/w/${workspaceId}`)} disabled={pending}>Go to overview</Button>
            </div>
            <Link href="/settings" className="mt-4 text-[13px] text-muted hover:text-ink">Account settings</Link>
          </div>
        )}
      </Card>
    </div>
  );
}
