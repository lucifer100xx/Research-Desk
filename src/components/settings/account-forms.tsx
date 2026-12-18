"use client";

import * as React from "react";
import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { LogOut, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { ThemeSwitcher } from "@/components/shell/theme-toggle";
import { LOCALES } from "@/lib/i18n";
import { changePasswordAction, signOutOtherSessionsAction, type AuthState } from "@/server/actions/auth";
import { deleteAccount, updatePreferences, updateProfile } from "@/server/actions/workspace";

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------
type ProfileFields = { full_name: string; institution: string; department: string; research_interests: string; bio: string };

export function ProfileForm({ initial }: { initial: ProfileFields }) {
  const router = useRouter();
  const [v, setV] = React.useState(initial);
  const [errors, setErrors] = React.useState<Record<string, string[] | undefined>>({});
  const [pending, start] = React.useTransition();
  const dirty = JSON.stringify(v) !== JSON.stringify(initial);
  const set = (k: keyof ProfileFields) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV((p) => ({ ...p, [k]: e.target.value }));

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await updateProfile(v);
          if (!r.ok) {
            setErrors(r.fieldErrors ?? {});
            return void toast.error(r.error);
          }
          setErrors({});
          toast.success("Profile saved");
          router.refresh();
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" htmlFor="pf-name" error={errors.full_name} className="sm:col-span-2">
          <Input id="pf-name" value={v.full_name} onChange={set("full_name")} maxLength={120} autoComplete="name" />
        </Field>
        <Field label="Institution" htmlFor="pf-inst">
          <Input id="pf-inst" value={v.institution} onChange={set("institution")} maxLength={200} autoComplete="organization" />
        </Field>
        <Field label="Department" htmlFor="pf-dept">
          <Input id="pf-dept" value={v.department} onChange={set("department")} maxLength={200} />
        </Field>
        <Field label="Research interests" htmlFor="pf-int" hint="Separate with commas." className="sm:col-span-2">
          <Input id="pf-int" value={v.research_interests} onChange={set("research_interests")} />
        </Field>
        <Field label="Short bio" htmlFor="pf-bio" className="sm:col-span-2" hint="Teammates see this on your member page.">
          <Textarea id="pf-bio" rows={3} value={v.bio} onChange={set("bio")} maxLength={1000} />
        </Field>
      </div>
      <Button type="submit" disabled={!dirty || pending}>{pending ? "Saving…" : "Save profile"}</Button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Appearance and language
// ---------------------------------------------------------------------------
export function PreferencesForm({ locale }: { locale: string }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  return (
    <div className="space-y-5">
      <div>
        <p className="mb-1.5 text-[13px] font-medium text-heading">Theme</p>
        <ThemeSwitcher onChange={(theme) => void updatePreferences({ theme })} />
      </div>
      <Field label="Language" htmlFor="pf-locale" hint="Menus, navigation and the main screens follow this. Your research content stays in whatever language you write it in.">
        <Select
          id="pf-locale"
          className="max-w-xs"
          defaultValue={locale}
          disabled={pending}
          onChange={(e) => {
            const next = e.target.value as "en" | "bn";
            start(async () => {
              const r = await updatePreferences({ locale: next });
              if (!r.ok) return void toast.error(r.error);
              document.cookie = `rd-locale=${next}; path=/; max-age=31536000; samesite=lax`;
              router.refresh();
            });
          }}
        >
          {LOCALES.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
        </Select>
      </Field>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------
const NOTIFICATION_TYPES: { key: string; label: string; hint: string }[] = [
  { key: "task", label: "Task assignments", hint: "Someone assigns you a task." },
  { key: "deadline", label: "Due dates", hint: "A task assigned to you is due soon or overdue." },
  { key: "comment", label: "Comments", hint: "New comments on things you created." },
  { key: "mention", label: "Mentions", hint: "Someone @mentions you in a comment or discussion." },
  { key: "feedback", label: "Supervisor feedback", hint: "A reviewer leaves feedback on your work." },
  { key: "review", label: "Reviews", hint: "Review requests (if you review) and decisions on your work." },
  { key: "announcement", label: "Announcements", hint: "Posts in a workspace's Announcements channel." },
  { key: "member", label: "Team changes", hint: "Someone accepts an invitation you sent." },
];

export function NotificationPrefs({ initial }: { initial: Record<string, boolean> }) {
  const [prefs, setPrefs] = React.useState(initial);
  const [pending, start] = React.useTransition();
  const toggle = (key: string, on: boolean) => {
    const next = { ...prefs, [key]: on };
    setPrefs(next);
    start(async () => {
      const r = await updatePreferences({ notification_prefs: next });
      if (!r.ok) {
        setPrefs(prefs);
        toast.error(r.error);
      }
    });
  };
  return (
    <fieldset disabled={pending}>
      <legend className="sr-only">In-app notifications</legend>
      <ul className="divide-y divide-line">
        {NOTIFICATION_TYPES.map((t) => (
          <li key={t.key}>
            <label className="flex cursor-pointer items-start gap-3 py-2.5">
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 accent-[var(--primary)]"
                checked={prefs[t.key] !== false}
                onChange={(e) => toggle(t.key, e.target.checked)}
              />
              <span>
                <span className="block text-[14px] text-heading">{t.label}</span>
                <span className="block text-[12.5px] text-muted">{t.hint}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[12.5px] text-muted">Workspace invitations always reach you, so you never miss being added to a project.</p>
    </fieldset>
  );
}

// ---------------------------------------------------------------------------
// Password and sessions
// ---------------------------------------------------------------------------
export function PasswordForm() {
  const formRef = React.useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState(async (prev: AuthState, form: FormData) => {
    const res = await changePasswordAction(prev, form);
    if (res?.message) {
      toast.success(res.message);
      formRef.current?.reset();
    }
    return res;
  }, undefined);
  const fe = state?.fieldErrors ?? {};
  return (
    <form ref={formRef} action={action} className="max-w-sm space-y-3">
      <Field label="Current password" htmlFor="pw-current" error={fe.current}>
        <Input id="pw-current" name="current" type="password" autoComplete="current-password" required />
      </Field>
      <Field label="New password" htmlFor="pw-new" error={fe.password} hint="At least 8 characters.">
        <Input id="pw-new" name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} />
      </Field>
      <Field label="Confirm new password" htmlFor="pw-confirm" error={fe.confirm}>
        <Input id="pw-confirm" name="confirm" type="password" autoComplete="new-password" required />
      </Field>
      {state?.error ? <p role="alert" className="text-[13px] text-danger">{state.error}</p> : null}
      <Button type="submit" disabled={pending}>{pending ? "Updating…" : "Update password"}</Button>
    </form>
  );
}

export function SignOutOthersButton() {
  const [pending, start] = React.useTransition();
  return (
    <Button
      variant="secondary"
      disabled={pending}
      onClick={() => start(async () => {
        const r = await signOutOtherSessionsAction();
        if (r?.error) toast.error(r.error);
        else toast.success(r?.message ?? "Done");
      })}
    >
      <LogOut /> Sign out other sessions
    </Button>
  );
}

// ---------------------------------------------------------------------------
// Delete account
// ---------------------------------------------------------------------------
export function DeleteAccountButton({ email, ownsWorkspaces }: { email: string; ownsWorkspaces: number }) {
  const [open, setOpen] = React.useState(false);
  const [confirm, setConfirm] = React.useState("");
  const [pending, start] = React.useTransition();
  return (
    <>
      <Button variant="danger-ghost" onClick={() => setOpen(true)}><Trash2 /> Delete my account</Button>
      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setConfirm(""); }}>
        <DialogContent
          title="Delete your account?"
          description="Your profile and sign-in go away. Sources, notes and findings you added stay in their workspaces, credited to a removed member."
        >
          {ownsWorkspaces > 0 ? (
            <p className="mb-3 rounded-lg bg-peach-soft px-3 py-2 text-[13px] text-peach-ink">
              You own {ownsWorkspaces} workspace{ownsWorkspaces === 1 ? "" : "s"}. Transfer ownership or delete {ownsWorkspaces === 1 ? "it" : "them"} first.
            </p>
          ) : null}
          <Field label={<>Type <span className="font-semibold">{email}</span> to confirm</>} htmlFor="del-acct">
            <Input id="del-acct" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
          </Field>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              variant="danger"
              disabled={pending || ownsWorkspaces > 0 || confirm.trim().toLowerCase() !== email.toLowerCase()}
              onClick={() => start(async () => {
                const r = await deleteAccount(confirm);
                if (r && !r.ok) toast.error(r.error);
              })}
            >
              {pending ? "Deleting…" : "Delete account"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

