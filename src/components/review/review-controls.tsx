"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, MessageSquareWarning, Send, ShieldCheck, XCircle, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Field, Textarea } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { requestReview, submitReview } from "@/server/actions/reviews";

type Target = "resource" | "finding" | "literature_review" | "task";
type Decision = "approved" | "changes_requested" | "rejected";

const DECISION_COPY: Record<Decision, { title: string; cta: string; hint: string }> = {
  approved: {
    title: "Verify this work",
    cta: "Verify",
    hint: "Verification is a human judgement. Confirm you have checked the source yourself.",
  },
  changes_requested: {
    title: "Request changes",
    cta: "Send back",
    hint: "Say exactly what needs fixing. The contributor sees this comment.",
  },
  rejected: {
    title: "Reject",
    cta: "Reject",
    hint: "Explain why so the contributor understands the decision.",
  },
};

/**
 * Review buttons shared by resources, findings, literature entries and tasks.
 * The server decides who may do what; these flags only hide buttons that would fail.
 */
export function ReviewControls({
  workspaceId,
  targetType,
  targetId,
  canRequest,
  canStart,
  canDecide,
  selfBlocked,
  requestLabel = "Request review",
  size = "sm",
}: {
  workspaceId: string;
  targetType: Target;
  targetId: string;
  canRequest: boolean;
  canStart: boolean;
  canDecide: boolean;
  selfBlocked?: boolean;
  requestLabel?: string;
  size?: "sm" | "md";
}) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [requestOpen, setRequestOpen] = React.useState(false);
  const [decision, setDecision] = React.useState<Decision | null>(null);
  const [comment, setComment] = React.useState("");
  const [checks, setChecks] = React.useState({ credibility: false, reference: false });

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, success: string, after?: () => void) =>
    start(async () => {
      const res = await fn();
      if (!res.ok) {
        toast.error(res.error ?? "Something went wrong");
        return;
      }
      toast.success(success);
      after?.();
      setComment("");
      router.refresh();
    });

  if (!canRequest && !canStart && !canDecide) return null;
  const needsComment = decision === "changes_requested" || decision === "rejected";
  const approveBlocked = decision === "approved" && targetType !== "task" && (!checks.credibility || !checks.reference);

  return (
    <div className="flex flex-wrap items-center gap-2">
      {canRequest ? (
        <Button size={size} variant="secondary" onClick={() => setRequestOpen(true)} disabled={pending}>
          <Send className="size-3.5" /> {requestLabel}
        </Button>
      ) : null}
      {canStart ? (
        <Button size={size} variant="secondary" disabled={pending} onClick={() => run(() => submitReview(workspaceId, targetType, targetId, "started"), "Marked as under review")}>
          <Eye className="size-3.5" /> Start review
        </Button>
      ) : null}
      {canDecide ? (
        <>
          <Button
            size={size}
            disabled={pending || selfBlocked}
            title={selfBlocked ? "You can't verify your own work. Ask another reviewer." : undefined}
            onClick={() => setDecision("approved")}
          >
            <CheckCircle2 className="size-3.5" /> {targetType === "task" ? "Approve" : "Verify"}
          </Button>
          <Button size={size} variant="secondary" disabled={pending} onClick={() => setDecision("changes_requested")}>
            <MessageSquareWarning className="size-3.5" /> Request changes
          </Button>
          <Button size={size} variant="danger-ghost" disabled={pending} onClick={() => setDecision("rejected")}>
            <XCircle className="size-3.5" /> Reject
          </Button>
        </>
      ) : null}
      {canDecide && selfBlocked ? <p className="w-full text-[12px] text-muted">You added this, so someone else has to verify it.</p> : null}

      <Dialog open={requestOpen} onOpenChange={setRequestOpen}>
        <DialogContent title="Request a review" description="Owners, team leaders and supervisors in this workspace will be notified.">
          <Field label="Note for the reviewer" hint="Optional. Point them at what to check.">
            <Textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2000} />
          </Field>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRequestOpen(false)}>Cancel</Button>
            <Button
              disabled={pending}
              onClick={() => run(() => requestReview(workspaceId, targetType, targetId, comment.trim() || undefined), "Review requested", () => setRequestOpen(false))}
            >
              Send request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={decision !== null} onOpenChange={(o) => !o && setDecision(null)}>
        {decision ? (
          <DialogContent title={DECISION_COPY[decision].title} description={DECISION_COPY[decision].hint}>
            {decision === "approved" && targetType !== "task" ? (
              <div className="mb-4 space-y-2.5 rounded-lg border border-line bg-card-muted/60 p-3">
                <label className="flex items-start gap-2.5 text-[13.5px]">
                  <Checkbox checked={checks.credibility} onCheckedChange={(v) => setChecks((c) => ({ ...c, credibility: v === true }))} className="mt-0.5" />
                  <span>I checked that the source is credible and relevant.</span>
                </label>
                <label className="flex items-start gap-2.5 text-[13.5px]">
                  <Checkbox checked={checks.reference} onCheckedChange={(v) => setChecks((c) => ({ ...c, reference: v === true }))} className="mt-0.5" />
                  <span>I checked the reference details and page numbers against the original.</span>
                </label>
              </div>
            ) : null}
            <Field label={needsComment ? "Comment" : "Comment (optional)"}>
              <Textarea rows={4} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={4000} required={needsComment} />
            </Field>
            <DialogFooter>
              <Button variant="ghost" onClick={() => setDecision(null)}>Cancel</Button>
              <Button
                variant={decision === "rejected" ? "danger" : "primary"}
                disabled={pending || (needsComment && !comment.trim()) || approveBlocked}
                onClick={() =>
                  run(
                    () => submitReview(workspaceId, targetType, targetId, decision, comment.trim() || undefined, decision === "approved" ? checks : undefined),
                    decision === "approved" ? "Verified" : decision === "rejected" ? "Rejected" : "Changes requested",
                    () => setDecision(null),
                  )
                }
              >
                {decision === "approved" ? <ShieldCheck className="size-3.5" /> : null}
                {DECISION_COPY[decision].cta}
              </Button>
            </DialogFooter>
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}
