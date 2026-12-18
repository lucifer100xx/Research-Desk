import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import { activityHref, describeActivity, type ActivityRow } from "@/lib/activity";
import { displayName, timeAgo } from "@/lib/utils";
import { getLocale } from "@/server/session";
import { getDictionary } from "@/lib/i18n";

// Server component: reads the viewer's language itself, so every page that shows a feed gets it translated.
export async function ActivityFeed({
  workspaceId,
  items,
  people,
  empty,
}: {
  workspaceId: string;
  items: ActivityRow[];
  people: Map<string, { full_name: string; email: string | null }>;
  empty?: string;
}) {
  const locale = await getLocale();
  const t = getDictionary(locale);
  if (!items.length) return <p className="py-6 text-center text-[13px] text-muted">{empty ?? t.common.noActivity}</p>;
  return (
    <ul className="space-y-3.5">
      {items.map((a) => {
        const actor = a.actor_id ? people.get(a.actor_id) : undefined;
        const { verb, object } = describeActivity(a, t);
        const name = actor ? displayName(actor) : t.common.formerMember;
        const href = activityHref(workspaceId, a);
        return (
          <li key={a.id} className="flex gap-2.5">
            <Avatar id={a.actor_id} name={name} size={26} />
            <div className="min-w-0 text-[13px] leading-snug">
              <span className="font-medium text-heading">{name}</span>{" "}
              {/* Bengali is verb-final: actor, object, verb. */}
              {locale === "bn" ? null : <><span className="text-ink/80">{verb}</span>{" "}</>}
              {object ? (
                href ? <Link href={href} className="text-ink hover:text-primary hover:underline">{object}</Link> : <span className="text-ink">{object}</span>
              ) : null}
              {locale === "bn" ? <>{object ? " " : null}<span className="text-ink/80">{verb}</span></> : null}
              <p className="text-[11.5px] text-muted">{timeAgo(a.created_at, locale)}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
