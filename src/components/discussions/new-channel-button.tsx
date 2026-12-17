"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { createChannel } from "@/server/actions/discussions";

export function NewChannelButton({ workspaceId }: { workspaceId: string }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [topic, setTopic] = React.useState("");
  const [pending, start] = React.useTransition();
  return (
    <>
      <Button variant="ghost" size="sm" className="w-full justify-start" onClick={() => setOpen(true)}><Plus /> New channel</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="New channel" description="Channels keep conversations about one topic together, like 'Methodology' or 'Survey design'.">
          <div className="space-y-3">
            <Field label="Name" htmlFor="ch-name"><Input id="ch-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} /></Field>
            <Field label="What it's for" htmlFor="ch-topic" hint="Optional"><Input id="ch-topic" value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={300} /></Field>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={pending || !name.trim()} onClick={() => start(async () => {
              const r = await createChannel(workspaceId, { name, topic });
              if (!r.ok) return void toast.error(r.error);
              setOpen(false);
              setName("");
              setTopic("");
              router.push(`/w/${workspaceId}/discussions?channel=${r.data.id}`);
            })}>Create channel</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
