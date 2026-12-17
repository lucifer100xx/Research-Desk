import { Avatar } from "@/components/ui/avatar";
import { displayName, formatDate } from "@/lib/utils";

export type ReviewRow = {
  id: string;
  actor_id: string | null;
  action: string;
  comment: string | null;
  checks: unknown;
  created_at: string;
  to_status: string | null;
};

const VERB: Record<string, string> = {
  requested: "requested a review",
  started: "started reviewing",
  approved: "verified this",
  changes_requested: "requested changes",
  rejected: "rejected this",
  comment: "left review feedback",
  reverted: "edited verified content, so it went back for review",
};

export function ReviewHistory({ reviews, people }: { reviews: ReviewRow[]; people: Map<string, { full_name: string; email: string | null }> }) {
  if (!reviews.length) return <p className="text-[13px] text-muted">No review activity yet.</p>;
  return (
    <ol className="relative space-y-4 border-l border-line pl-5">
      {reviews.map((r) => {
        const who = r.actor_id ? people.get(r.actor_id) : undefined;
        const checks = (r.checks ?? {}) as { credibility?: boolean; reference?: boolean };
        return (
          <li key={r.id} className="relative">
            <span className="absolute -left-[27px] top-1 grid size-3.5 place-items-center rounded-full border border-line bg-card">
              <span className={`size-1.5 rounded-full ${r.action === "approved" ? "bg-sage" : r.action === "rejected" ? "bg-danger" : "bg-primary"}`} />
            </span>
            <div className="flex items-center gap-2 text-[13px]">
              <Avatar id={r.actor_id} name={displayName(who)} size={22} />
              <span className="font-medium text-heading">{displayName(who)}</span>
              <span className="text-ink/80">{VERB[r.action] ?? r.action}</span>
            </div>
            <p className="mt-0.5 text-[11.5px] text-muted">{formatDate(r.created_at, "MMM d, yyyy 'at' h:mm a")}</p>
            {r.comment ? <p className="mt-1.5 whitespace-pre-wrap rounded-lg bg-card-muted px-3 py-2 text-[13px] text-ink">{r.comment}</p> : null}
            {r.action === "approved" && (checks.credibility || checks.reference) ? (
              <p className="mt-1 text-[12px] text-sage-ink">
                Checked: {[checks.credibility && "source credibility", checks.reference && "reference details"].filter(Boolean).join(", ")}
              </p>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
