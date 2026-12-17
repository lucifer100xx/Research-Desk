"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BarChart3, Crown, LogOut, MoreHorizontal, UserMinus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dropdown, DropdownContent, DropdownItem, DropdownSeparator, DropdownTrigger } from "@/components/ui/dropdown";
import { ROLE_LABEL, type Role } from "@/lib/permissions";
import { removeMember, setMemberRole, transferOwnership } from "@/server/actions/workspace";

export function RoleSelect({ workspaceId, userId, role, options, name }: { workspaceId: string; userId: string; role: Role; options: Role[]; name: string }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  return (
    <select
      aria-label={`Role for ${name}`}
      value={role}
      disabled={pending}
      onChange={(e) => {
        const next = e.target.value as Exclude<Role, "owner">;
        start(async () => {
          const r = await setMemberRole(workspaceId, userId, next);
          if (!r.ok) return void toast.error(r.error);
          toast.success(`${name} is now ${ROLE_LABEL[next]}`);
          router.refresh();
        });
      }}
      className="h-8 rounded-md border border-line bg-card px-2 text-[13px]"
    >
      {[role, ...options.filter((o) => o !== role)].map((o) => <option key={o} value={o}>{ROLE_LABEL[o]}</option>)}
    </select>
  );
}

export function MemberMenu({
  workspaceId,
  userId,
  name,
  canRemove,
  canTransfer,
  isSelf,
}: {
  workspaceId: string;
  userId: string;
  name: string;
  canRemove: boolean;
  canTransfer: boolean;
  isSelf: boolean;
}) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, msg: string) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) return void toast.error(r.error ?? "Something went wrong");
      toast.success(msg);
      router.refresh();
    });
  return (
    <Dropdown>
      <DropdownTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${name}`} disabled={pending}><MoreHorizontal /></Button>
      </DropdownTrigger>
      <DropdownContent align="end">
        <DropdownItem asChild>
          <Link href={`/w/${workspaceId}/team/${userId}`}><BarChart3 className="size-4" /> Contributions</Link>
        </DropdownItem>
        {canTransfer ? (
          <DropdownItem
            onSelect={() => {
              if (confirm(`Make ${name} the owner? You will become a Team Leader and can't undo this yourself.`)) run(() => transferOwnership(workspaceId, userId), `${name} now owns this workspace`);
            }}
          >
            <Crown className="size-4" /> Transfer ownership
          </DropdownItem>
        ) : null}
        {canRemove ? (
          <>
            <DropdownSeparator />
            <DropdownItem
              danger
              onSelect={() => {
                const q = isSelf ? "Leave this workspace? You'll lose access until someone invites you again." : `Remove ${name} from this workspace? Their contributions stay.`;
                if (confirm(q)) run(() => removeMember(workspaceId, userId), isSelf ? "You left the workspace" : `${name} was removed`);
              }}
            >
              {isSelf ? <LogOut className="size-4" /> : <UserMinus className="size-4" />} {isSelf ? "Leave workspace" : "Remove from workspace"}
            </DropdownItem>
          </>
        ) : null}
      </DropdownContent>
    </Dropdown>
  );
}
