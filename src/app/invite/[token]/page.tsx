import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUser } from "@/server/session";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ROLE_DESCRIPTION, ROLE_LABEL, type Role } from "@/lib/permissions";
import { formatDate } from "@/lib/utils";
import { BooksIllustration } from "@/components/illustrations";
import { InviteActions } from "./invite-actions";

export const metadata: Metadata = { title: "Invitation" };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const user = await getUser();
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(`/invite/${token}`)}`);
  const supabase = await createClient();
  const { data } = /^[0-9a-f]{48}$/.test(token) ? await supabase.rpc("get_invitation", { p_token: token }) : { data: null };
  const inv = data?.[0];
  const { data: member } = inv
    ? await supabase.from("workspace_members").select("role").eq("workspace_id", inv.workspace_id).eq("user_id", user.id).maybeSingle()
    : { data: null };

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <header className="border-b border-line"><div className="mx-auto flex h-14 max-w-3xl items-center px-5"><Link href="/" className="wordmark text-[20px]">ResearchDesk</Link></div></header>
      <main className="flex flex-1 items-center justify-center px-5 py-10">
        <Card className="w-full max-w-md p-7 text-center">
          <BooksIllustration className="mx-auto w-40" />
          {!inv ? (
            <>
              <h1 className="mt-4 text-[24px] font-semibold">This invitation isn't valid</h1>
              <p className="mt-2 text-[14px] text-muted">Ask the person who invited you for a new link.</p>
              <Button asChild className="mt-5"><Link href="/dashboard">Go to ResearchDesk</Link></Button>
            </>
          ) : member ? (
            <>
              <h1 className="mt-4 text-[24px] font-semibold">You're already a member</h1>
              <p className="mt-2 text-[14px] text-muted">of {inv.workspace_name}.</p>
              <Button asChild className="mt-5"><Link href={`/w/${inv.workspace_id}`}>Open workspace</Link></Button>
            </>
          ) : inv.status !== "pending" && !(inv.status === "accepted" && !inv.email) ? (
            <>
              <h1 className="mt-4 text-[24px] font-semibold">This invitation has {inv.status}</h1>
              <p className="mt-2 text-[14px] text-muted">Ask {inv.inviter_name || "the workspace owner"} for a new link to {inv.workspace_name}.</p>
            </>
          ) : (
            <>
              <p className="eyebrow mt-4">Invitation</p>
              <h1 className="mt-2 text-[24px] font-semibold">Join {inv.workspace_name}</h1>
              <p className="mt-2 text-[14px] text-muted">
                {inv.inviter_name || "Someone"} invited you as <span className="font-medium text-ink">{ROLE_LABEL[inv.role as Role]}</span>.
              </p>
              <p className="mt-1 text-[12.5px] text-muted">{ROLE_DESCRIPTION[inv.role as Role]}</p>
              {inv.email && inv.email !== user.email?.toLowerCase() ? (
                <p className="mt-4 rounded-lg border border-peach bg-peach-soft px-3 py-2 text-[13px] text-peach-ink">
                  This invitation was sent to {inv.email}. You're signed in as {user.email}.
                </p>
              ) : null}
              <InviteActions token={token} canDecline={!!inv.email} />
              <p className="mt-4 text-[12px] text-muted">Expires {formatDate(inv.expires_at)}</p>
            </>
          )}
        </Card>
      </main>
    </div>
  );
}
