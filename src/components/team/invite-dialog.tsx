"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Link2, Loader2, Mail, Plus, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/input";
import { CopyButton } from "@/components/ui/copy-button";
import { ROLE_DESCRIPTION, ROLE_LABEL, type Role } from "@/lib/permissions";
import { createInvitations, type InviteResult } from "@/server/actions/workspace";

type Invitable = Exclude<Role, "owner">;
type Row = { email: string; role: Invitable };

export function InviteButton({ workspaceId, roles }: { workspaceId: string; roles: Invitable[] }) {
  const router = useRouter();
  const fallback = roles.includes("researcher") ? "researcher" : roles[0];
  const [open, setOpen] = React.useState(false);
  const [mode, setMode] = React.useState<"email" | "link">("email");
  const [rows, setRows] = React.useState<Row[]>([{ email: "", role: fallback }]);
  const [linkRole, setLinkRole] = React.useState<Invitable>(fallback);
  const [days, setDays] = React.useState(7);
  const [results, setResults] = React.useState<InviteResult[] | null>(null);
  const [pending, start] = React.useTransition();

  const reset = () => {
    setRows([{ email: "", role: fallback }]);
    setResults(null);
  };
  const submit = () =>
    start(async () => {
      const invites = mode === "link" ? [{ email: null, role: linkRole }] : rows.filter((r) => r.email.trim()).map((r) => ({ email: r.email.trim(), role: r.role }));
      if (!invites.length) return void toast.error("Add at least one email address");
      const r = await createInvitations(workspaceId, invites, days);
      if (!r.ok) return void toast.error(r.error);
      setResults(r.data);
      router.refresh();
    });

  return (
    <>
      <Button onClick={() => setOpen(true)}><UserPlus /> Invite people</Button>
      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
        <DialogContent title="Invite to this workspace" description="People only see this workspace once they accept. You can change their role later." wide>
          {results ? (
            <div className="space-y-3">
              <p className="text-[13.5px]">
                {mode === "link" ? "Share this link. Anyone who has it can join until it expires, so send it privately." : "Invitations created."}
              </p>
              <ul className="space-y-2">
                {results.map((r, i) => (
                  <li key={i} className="rounded-lg border border-line bg-bg/60 p-3 text-[13px]">
                    <div className="flex items-center gap-2">
                      {r.email ? <Mail className="size-4 text-primary" /> : <Link2 className="size-4 text-primary" />}
                      <span className="font-medium text-heading">{r.email ?? "Invite link"}</span>
                      <span className="ml-auto text-[12px] text-muted">{r.email ? (r.emailed ? "Email sent" : "Email not configured, copy the link") : null}</span>
                    </div>
                    <div className="mt-2 flex items-center gap-1 rounded-md border border-line bg-card px-2 py-1">
                      <code className="min-w-0 flex-1 truncate text-[12px]">{r.link}</code>
                      <CopyButton text={r.link} label="Copy invite link" />
                    </div>
                  </li>
                ))}
              </ul>
              <DialogFooter>
                <Button variant="ghost" onClick={reset}>Invite more</Button>
                <Button onClick={() => { setOpen(false); reset(); }}>Done</Button>
              </DialogFooter>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex rounded-lg bg-card-muted p-1" role="tablist" aria-label="Invite method">
                {(["email", "link"] as const).map((m) => (
                  <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
                    className={mode === m ? "flex-1 rounded-md bg-card px-3 py-1.5 text-[13px] font-medium text-heading shadow-sm" : "flex-1 rounded-md px-3 py-1.5 text-[13px] text-muted"}>
                    {m === "email" ? "By email" : "Shareable link"}
                  </button>
                ))}
              </div>
              {mode === "email" ? (
                <div className="space-y-2">
                  {rows.map((r, i) => (
                    <div key={i} className="flex gap-2">
                      <Input type="email" aria-label={`Email ${i + 1}`} placeholder="name@university.edu" value={r.email} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, email: e.target.value } : x)))} />
                      <Select aria-label={`Role ${i + 1}`} className="w-40" value={r.role} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, role: e.target.value as Invitable } : x)))}>
                        {roles.map((ro) => <option key={ro} value={ro}>{ROLE_LABEL[ro]}</option>)}
                      </Select>
                      {rows.length > 1 ? (
                        <Button variant="ghost" size="icon" aria-label={`Remove row ${i + 1}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}><Trash2 /></Button>
                      ) : null}
                    </div>
                  ))}
                  {rows.length < 25 ? (
                    <Button variant="ghost" size="sm" onClick={() => setRows([...rows, { email: "", role: fallback }])}><Plus /> Add another</Button>
                  ) : null}
                </div>
              ) : (
                <Field label="Role for people who join with the link" htmlFor="link-role">
                  <Select id="link-role" value={linkRole} onChange={(e) => setLinkRole(e.target.value as Invitable)}>
                    {roles.map((ro) => <option key={ro} value={ro}>{ROLE_LABEL[ro]}</option>)}
                  </Select>
                </Field>
              )}
              <Field label="Expires after" htmlFor="inv-days">
                <Select id="inv-days" value={String(days)} onChange={(e) => setDays(Number(e.target.value))}>
                  {[1, 3, 7, 14, 30].map((d) => <option key={d} value={d}>{d} day{d === 1 ? "" : "s"}</option>)}
                </Select>
              </Field>
              <dl className="grid gap-x-4 gap-y-1.5 rounded-lg bg-card-muted p-3 text-[12.5px] sm:grid-cols-[110px_1fr]">
                {roles.map((ro) => (
                  <React.Fragment key={ro}>
                    <dt className="font-medium text-heading">{ROLE_LABEL[ro]}</dt>
                    <dd className="text-muted">{ROLE_DESCRIPTION[ro]}</dd>
                  </React.Fragment>
                ))}
              </dl>
              <DialogFooter>
                <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
                <Button onClick={submit} disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : null} {mode === "link" ? "Create link" : "Send invitations"}</Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function RevokeInviteButton({ workspaceId, id }: { workspaceId: string; id: string }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  return (
    <Button variant="danger-ghost" size="sm" disabled={pending}
      onClick={() => start(async () => {
        const { revokeInvitation } = await import("@/server/actions/workspace");
        const r = await revokeInvitation(id, workspaceId);
        if (!r.ok) return void toast.error(r.error);
        toast.success("Invitation revoked");
        router.refresh();
      })}>
      Revoke
    </Button>
  );
}
