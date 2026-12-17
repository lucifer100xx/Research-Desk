import type { Metadata } from "next";
import Link from "next/link";
import { Bell } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn, timeAgo } from "@/lib/utils";
import { markAllNotificationsRead } from "@/server/actions/notifications";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const { filter } = await searchParams;
  const supabase = await createClient();
  let q = supabase.from("notifications").select("id, type, title, body, link, read_at, created_at, workspace:workspaces(name)").order("created_at", { ascending: false }).limit(100);
  if (filter === "unread") q = q.is("read_at", null);
  const { data } = await q;
  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <PageHeader
        title="Notifications"
        actions={
          <>
            <Button asChild variant={filter === "unread" ? "secondary" : "ghost"} size="sm"><Link href={filter === "unread" ? "/notifications" : "/notifications?filter=unread"}>{filter === "unread" ? "Show all" : "Unread only"}</Link></Button>
            <form action={markAllNotificationsRead}><Button type="submit" variant="secondary" size="sm">Mark all read</Button></form>
            <Button asChild variant="ghost" size="sm"><Link href="/settings#notifications">Preferences</Link></Button>
          </>
        }
      />
      {!data?.length ? (
        <EmptyState icon={<Bell />} title="Nothing here" description="Assignments, review results, mentions and announcements will appear here." />
      ) : (
        <Card className="divide-y divide-line">
          {data.map((n) => {
            const content = (
              <div className={cn("flex gap-3 px-4 py-3", !n.read_at && "bg-peach-soft/40")}>
                <span className={cn("mt-2 size-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-primary")} />
                <div className="min-w-0">
                  <p className="text-[14px] text-ink">{n.title}</p>
                  {n.body ? <p className="mt-0.5 line-clamp-2 text-[13px] text-muted">{n.body}</p> : null}
                  <p className="mt-0.5 text-[12px] text-muted">{n.workspace?.name ? `${n.workspace.name} · ` : ""}{timeAgo(n.created_at)}</p>
                </div>
              </div>
            );
            return n.link ? <Link key={n.id} href={`/notifications/open/${n.id}`} className="block hover:bg-card-muted">{content}</Link> : <div key={n.id}>{content}</div>;
          })}
        </Card>
      )}
    </main>
  );
}
