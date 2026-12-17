"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CornerDownRight, MessageSquareWarning, Trash2 } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { addComment, deleteComment } from "@/server/actions/comments";
import { RichText } from "./rich-text";
import { MentionTextarea, type MentionPerson } from "./mention-textarea";
import { timeAgo } from "@/lib/utils";

export type CommentRow = {
  id: string;
  author_id: string | null;
  author_name: string;
  body: string;
  parent_id: string | null;
  is_feedback: boolean;
  created_at: string;
  edited_at: string | null;
};

type TargetType = "resource" | "finding" | "task" | "note" | "literature_review";

export function CommentThread({
  workspaceId,
  targetType,
  targetId,
  comments,
  currentUserId,
  people,
  canComment,
  canGiveFeedback,
  canModerate,
  path,
  emptyText = "No comments yet. Start the conversation.",
}: {
  workspaceId: string;
  targetType: TargetType;
  targetId: string;
  comments: CommentRow[];
  currentUserId: string;
  people: MentionPerson[];
  canComment: boolean;
  canGiveFeedback: boolean;
  canModerate: boolean;
  path: string;
  emptyText?: string;
}) {
  const roots = comments.filter((c) => !c.parent_id);
  const replies = (id: string) => comments.filter((c) => c.parent_id === id);

  return (
    <div className="space-y-5">
      {roots.length === 0 ? <p className="text-[13px] text-muted">{emptyText}</p> : null}
      <ul className="space-y-5">
        {roots.map((c) => (
          <li key={c.id}>
            <CommentItem c={c} {...{ workspaceId, currentUserId, canModerate, path }} />
            <div className="ml-9 mt-3 space-y-3 border-l border-line pl-4">
              {replies(c.id).map((r) => (
                <CommentItem key={r.id} c={r} {...{ workspaceId, currentUserId, canModerate, path }} />
              ))}
              {canComment ? <Composer {...{ workspaceId, targetType, targetId, people, path }} parentId={c.id} compact canGiveFeedback={false} /> : null}
            </div>
          </li>
        ))}
      </ul>
      {canComment ? (
        <Composer {...{ workspaceId, targetType, targetId, people, path, canGiveFeedback }} />
      ) : (
        <p className="text-[12.5px] text-muted">Viewers can read the discussion but not post.</p>
      )}
    </div>
  );
}

function CommentItem({ c, workspaceId, currentUserId, canModerate, path }: { c: CommentRow; workspaceId: string; currentUserId: string; canModerate: boolean; path: string }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  void workspaceId;
  return (
    <div className="group flex gap-3">
      <Avatar id={c.author_id} name={c.author_name} size={28} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          <span className="font-medium text-heading">{c.author_name}</span>
          <span className="text-[11.5px] text-muted">{timeAgo(c.created_at)}{c.edited_at ? " · edited" : ""}</span>
          {c.is_feedback ? <Badge tone="lavender"><MessageSquareWarning className="size-3" /> Reviewer feedback</Badge> : null}
          {(c.author_id === currentUserId || canModerate) ? (
            <button
              type="button"
              className="ml-auto rounded p-1 text-muted opacity-0 hover:text-danger focus:opacity-100 group-hover:opacity-100"
              aria-label="Delete comment"
              disabled={pending}
              onClick={() => {
                if (!confirm("Delete this comment?")) return;
                start(async () => {
                  const res = await deleteComment(c.id, path);
                  if (!res.ok) toast.error(res.error);
                  else router.refresh();
                });
              }}
            >
              <Trash2 className="size-3.5" />
            </button>
          ) : null}
        </div>
        <RichText text={c.body} className="mt-0.5 whitespace-pre-wrap break-words text-[14px] leading-relaxed text-ink" />
      </div>
    </div>
  );
}

function Composer({
  workspaceId,
  targetType,
  targetId,
  people,
  path,
  parentId,
  compact,
  canGiveFeedback,
}: {
  workspaceId: string;
  targetType: TargetType;
  targetId: string;
  people: MentionPerson[];
  path: string;
  parentId?: string;
  compact?: boolean;
  canGiveFeedback: boolean;
}) {
  const router = useRouter();
  const [body, setBody] = React.useState("");
  const [open, setOpen] = React.useState(!compact);
  const [feedback, setFeedback] = React.useState(false);
  const [pending, start] = React.useTransition();

  const submit = () => {
    if (!body.trim()) return;
    start(async () => {
      const res = await addComment({ workspaceId, targetType, targetId, body, parentId: parentId ?? null, isFeedback: feedback, path });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setBody("");
      setFeedback(false);
      if (compact) setOpen(false);
      router.refresh();
    });
  };

  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-1.5 text-[12.5px] text-muted hover:text-primary">
        <CornerDownRight className="size-3.5" /> Reply
      </button>
    );

  return (
    <div className="space-y-2">
      <MentionTextarea
        value={body}
        onValueChange={setBody}
        people={people}
        onSubmit={submit}
        rows={compact ? 2 : 3}
        maxLength={5000}
        placeholder={compact ? "Write a reply…" : "Add a comment. Type @ to mention someone."}
        aria-label={compact ? "Reply" : "Comment"}
        autoFocus={compact}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        {canGiveFeedback ? (
          <label className="flex items-center gap-2 text-[12.5px] text-muted">
            <Checkbox checked={feedback} onCheckedChange={(v) => setFeedback(v === true)} /> Mark as reviewer feedback
          </label>
        ) : (
          <span className="text-[11.5px] text-muted">Ctrl + Enter to send</span>
        )}
        <div className="flex gap-2">
          {compact ? <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button> : null}
          <Button size="sm" onClick={submit} disabled={pending || !body.trim()}>
            {compact ? "Reply" : "Comment"}
          </Button>
        </div>
      </div>
    </div>
  );
}
