"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BookOpen, CheckCircle2, MessageSquare, MoreHorizontal, Pin } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dropdown, DropdownContent, DropdownItem, DropdownSeparator, DropdownTrigger } from "@/components/ui/dropdown";
import { RichText } from "@/components/comments/rich-text";
import { MentionTextarea, type MentionPerson } from "@/components/comments/mention-textarea";
import { deleteMessage, editMessage, flagMessage } from "@/server/actions/discussions";
import { cn, timeAgo } from "@/lib/utils";

export type MessageRow = {
  id: string;
  author_id: string | null;
  author_name: string;
  body: string;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
  is_pinned: boolean;
  is_decision: boolean;
  resource: { id: string; title: string } | null;
  reply_count: number;
  last_reply_at: string | null;
};

export function MessageItem({
  m,
  workspaceId,
  currentUserId,
  canModerate,
  threadHref,
  people,
  compact,
}: {
  m: MessageRow;
  workspaceId: string;
  currentUserId: string;
  canModerate: boolean;
  threadHref?: string;
  people: MentionPerson[];
  compact?: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(m.body);
  const [pending, start] = React.useTransition();
  const mine = m.author_id === currentUserId;
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) return void toast.error(r.error ?? "Something went wrong");
      after?.();
      router.refresh();
    });

  if (m.deleted_at) {
    return (
      <div className="flex gap-3 px-4 py-2 text-[13px] italic text-muted">
        <span className="w-8" /> Message deleted
        {threadHref && m.reply_count ? <Link href={threadHref} scroll={false} className="not-italic text-primary hover:underline">{m.reply_count} repl{m.reply_count === 1 ? "y" : "ies"}</Link> : null}
      </div>
    );
  }

  return (
    <article id={`m-${m.id}`} className={cn("group relative flex gap-3 px-4 py-2.5 hover:bg-bg/70", m.is_decision && "bg-sage-soft/50", compact && "py-2")}>
      <Avatar id={m.author_id} name={m.author_name} size={32} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-[13.5px] font-medium text-heading">{m.author_name}</span>
          <time dateTime={m.created_at} className="text-[11.5px] text-muted">{timeAgo(m.created_at)}{m.edited_at ? " · edited" : ""}</time>
          {m.is_pinned ? <span className="flex items-center gap-0.5 text-[11.5px] text-primary"><Pin className="size-3" /> Pinned</span> : null}
          {m.is_decision ? <span className="flex items-center gap-0.5 text-[11.5px] font-medium text-sage-ink"><CheckCircle2 className="size-3" /> Decision</span> : null}
        </div>
        {editing ? (
          <div className="mt-1 space-y-2">
            <MentionTextarea value={draft} onValueChange={setDraft} people={people} rows={3} aria-label="Edit message"
              onSubmit={() => run(() => editMessage(workspaceId, m.id, draft), () => setEditing(false))}
              className="w-full rounded-lg border border-line bg-card px-3 py-2 text-[14px] focus:border-primary focus:outline-none" />
            <div className="flex gap-2">
              <Button size="sm" disabled={pending || !draft.trim()} onClick={() => run(() => editMessage(workspaceId, m.id, draft), () => setEditing(false))}>Save</Button>
              <Button size="sm" variant="ghost" onClick={() => { setEditing(false); setDraft(m.body); }}>Cancel</Button>
            </div>
          </div>
        ) : (
          <RichText text={m.body} className="whitespace-pre-wrap break-words text-[14px] leading-relaxed" />
        )}
        {m.resource ? (
          <Link href={`/w/${workspaceId}/library/${m.resource.id}`} className="mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-md border border-line bg-card px-2 py-1 text-[12.5px] hover:border-line-strong">
            <BookOpen className="size-3.5 shrink-0 text-primary" /> <span className="truncate">{m.resource.title}</span>
          </Link>
        ) : null}
        {threadHref ? (
          <Link href={threadHref} scroll={false} className="mt-1 flex w-fit items-center gap-1 text-[12.5px] text-primary hover:underline">
            <MessageSquare className="size-3.5" />
            {m.reply_count ? `${m.reply_count} repl${m.reply_count === 1 ? "y" : "ies"} · last ${timeAgo(m.last_reply_at!)}` : "Reply in thread"}
          </Link>
        ) : null}
      </div>
      {mine || canModerate ? (
        <div className="absolute right-3 top-2 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 max-lg:opacity-100">
          <Dropdown>
            <DropdownTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Message actions" disabled={pending}><MoreHorizontal /></Button>
            </DropdownTrigger>
            <DropdownContent align="end">
              {mine ? <DropdownItem onSelect={() => setEditing(true)}>Edit</DropdownItem> : null}
              <DropdownItem onSelect={() => run(() => flagMessage(workspaceId, m.id, "is_pinned", !m.is_pinned))}>{m.is_pinned ? "Unpin" : "Pin to channel"}</DropdownItem>
              <DropdownItem onSelect={() => run(() => flagMessage(workspaceId, m.id, "is_decision", !m.is_decision))}>{m.is_decision ? "Unmark decision" : "Mark as decision"}</DropdownItem>
              <DropdownSeparator />
              <DropdownItem danger onSelect={() => confirm("Delete this message?") && run(() => deleteMessage(workspaceId, m.id))}>Delete</DropdownItem>
            </DropdownContent>
          </Dropdown>
        </div>
      ) : null}
    </article>
  );
}
