"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { acceptInvitation, declineInvitation } from "@/server/actions/workspace";

export function InviteActions({ token, canDecline }: { token: string; canDecline: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="mt-6 flex justify-center gap-3">
      {canDecline ? (
        <Button variant="secondary" disabled={pending} onClick={() => start(async () => {
          const res = await declineInvitation(token);
          if (!res.ok) return void toast.error(res.error);
          toast.success("Invitation declined");
          router.push("/dashboard");
        })}>Decline</Button>
      ) : null}
      <Button disabled={pending} onClick={() => start(async () => {
        const res = await acceptInvitation(token);
        if (!res.ok) return void toast.error(res.error);
        router.push(`/w/${res.data.workspaceId}`);
      })}>Accept invitation</Button>
    </div>
  );
}
