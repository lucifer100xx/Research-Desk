"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { respondToInvitation } from "@/server/actions/workspace";

export function RespondButtons({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const respond = (accept: boolean) =>
    start(async () => {
      const res = await respondToInvitation(id, accept);
      if (!res.ok) return void toast.error(res.error);
      if (accept && res.data.workspaceId) router.push(`/w/${res.data.workspaceId}`);
      else router.refresh();
    });
  return (
    <div className="flex gap-2">
      <Button variant="secondary" size="sm" disabled={pending} onClick={() => respond(false)}>Decline</Button>
      <Button size="sm" disabled={pending} onClick={() => respond(true)}>Accept</Button>
    </div>
  );
}
