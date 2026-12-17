"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Link2, Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MentionTextarea, type MentionPerson } from "@/components/comments/mention-textarea";
import { postMessage } from "@/server/actions/discussions";

export function Composer({
  workspaceId,
  channelId,
  parentId,
  people,
  resources,
  placeholder,
  disabledReason,
}: {
  workspaceId: string;
  channelId: string;
  parentId?: string;
  people: MentionPerson[];
  resources: { id: string; title: string }[];
  placeholder: string;
  disabledReason?: string | null;
}) {
  const router = useRouter();
  const [body, setBody] = React.useState("");
  const [resource, setResource] = React.useState("");
  const [showLink, setShowLink] = React.useState(false);
  const [pending, start] = React.useTransition();
  if (disabledReason) return <p className="rounded-lg bg-card-muted px-3 py-2.5 text-[13px] text-muted">{disabledReason}</p>;
  const send = () => {
    if (!body.trim() || pending) return;
    start(async () => {
      const r = await postMessage(workspaceId, { channel_id: channelId, parent_id: parentId ?? null, body, resource_id: resource || null });
      if (!r.ok) return void toast.error(r.error);
      setBody("");
      setResource("");
      setShowLink(false);
      router.refresh();
    });
  };
  return (
    <form
      className="rounded-xl border border-line bg-card p-2 shadow-soft focus-within:border-primary"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <MentionTextarea
        value={body}
        onValueChange={setBody}
        people={people}
        onSubmit={send}
        rows={2}
        maxLength={8000}
        placeholder={placeholder}
        aria-label={placeholder}
        className="w-full resize-none border-0 bg-transparent px-2 py-1.5 text-[14px] focus:outline-none"
      />
      {showLink ? (
        <div className="flex items-center gap-2 px-2 pb-1">
          <select aria-label="Attach a source" value={resource} onChange={(e) => setResource(e.target.value)} className="h-8 min-w-0 flex-1 rounded-md border border-line bg-card px-2 text-[12.5px]">
            <option value="">Choose a source to link…</option>
            {resources.map((r) => <option key={r.id} value={r.id}>{r.title.slice(0, 90)}</option>)}
          </select>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove link" onClick={() => { setShowLink(false); setResource(""); }}><X /></Button>
        </div>
      ) : null}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-1">
          {!showLink && resources.length ? (
            <Button type="button" variant="ghost" size="sm" onClick={() => setShowLink(true)}><Link2 /> Link a source</Button>
          ) : null}
          <span className="hidden text-[11.5px] text-muted sm:inline">@ to mention · Ctrl+Enter to send</span>
        </div>
        <Button type="submit" size="sm" disabled={pending || !body.trim()}><Send /> Send</Button>
      </div>
    </form>
  );
}
