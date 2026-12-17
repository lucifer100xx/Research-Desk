import type { Metadata } from "next";
import { Mail } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { ROLE_LABEL, type Role } from "@/lib/permissions";
import { formatDate } from "@/lib/utils";
import { RespondButtons } from "./respond-buttons";

export const metadata: Metadata = { title: "Invitations" };

export default async function InvitationsPage() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_invitations");
  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <PageHeader title="Invitations" description="Workspaces you've been invited to by email." />
      {!data?.length ? (
        <EmptyState icon={<Mail />} title="No pending invitations" description="When someone invites your email address to a workspace, it shows up here." />
      ) : (
        <div className="space-y-3">
          {data.map((inv) => (
            <Card key={inv.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-[15px] font-semibold text-heading">{inv.workspace_name}</p>
                <p className="text-[13px] text-muted">{inv.inviter_name || "Someone"} invited you as {ROLE_LABEL[inv.role as Role]} · expires {formatDate(inv.expires_at)}</p>
              </div>
              <RespondButtons id={inv.id} />
            </Card>
          ))}
        </div>
      )}
    </main>
  );
}
