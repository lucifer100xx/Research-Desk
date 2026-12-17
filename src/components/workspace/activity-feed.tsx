import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import { activityHref, describeActivity, type ActivityRow } from "@/lib/activity";
import { displayName, timeAgo } from "@/lib/utils";

export function ActivityFeed({
  workspaceId,
  items,
  people,
  empty = "No activity yet.",
}: {
  workspaceId: string;
  items: ActivityRow[];
  people: Map<string, { full_name: string; email: string | null }>;
  empty?: string;
}) {
  if (!items.length) return <p className="py-6 text-center text-[13px] text-muted">{empty}</p>;
  return (
    <ul className="space-y-3.5">
      {items.map((a) => {
        const actor = a.actor_id ? people.get(a.actor_id) : undefined;
        const { verb, object } = describeActivity(a);
        const href = activityHref(workspaceId, a);
        return (
          <li key={a.id} className="flex gap-2.5">
            <Avatar id={a.actor_id} name={displayName(actor)} size={26} />
            <div className="min-w-0 text-[13px] leading-snug">
              <span className="font-medium text-heading">{displayName(actor)}</span>{" "}
              <span className="text-ink/80">{verb}</span>{" "}
              {object ? (
                href ? <Link href={href} className="text-ink hover:text-primary hover:underline">{object}</Link> : <span className="text-ink">{object}</span>
              ) : null}
              <p className="text-[11.5px] text-muted">{timeAgo(a.created_at)}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
