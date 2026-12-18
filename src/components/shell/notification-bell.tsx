"use client";

import Link from "next/link";
import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";
import { Popover } from "radix-ui";
import { createClient } from "@/lib/supabase/client";
import { subscribeAuthed } from "@/lib/supabase/realtime";
import { useI18n } from "@/components/i18n-provider";
import { num, plural } from "@/lib/i18n";
import { cn, timeAgo } from "@/lib/utils";

type Notification = { id: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string };

export function NotificationBell({ userId, initialUnread, label }: { userId: string; initialUnread: number; label: string }) {
  const { t, locale } = useI18n();
  const [unread, setUnread] = useState(initialUnread);
  const [items, setItems] = useState<Notification[] | null>(null);
  const [open, setOpen] = useState(false);
  const router = useRouter();

  const load = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("notifications")
      .select("id, title, body, link, read_at, created_at")
      .order("created_at", { ascending: false })
      .limit(12);
    setItems(data ?? []);
  }, []);

  useEffect(() => {
    return subscribeAuthed(`notifications:${userId}`, (ch) =>
      ch.on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, () => {
        setUnread((n) => n + 1);
        setItems(null);
      }),
    );
  }, [userId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch when the panel opens
    if (open && items === null) void load();
  }, [open, items, load]);

  async function markAllRead() {
    const supabase = createClient();
    await supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
    setUnread(0);
    setItems((list) => list?.map((n) => ({ ...n, read_at: n.read_at ?? new Date().toISOString() })) ?? null);
  }

  async function openItem(n: Notification) {
    if (!n.read_at) {
      const supabase = createClient();
      await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", n.id);
      setUnread((u) => Math.max(0, u - 1));
    }
    setOpen(false);
    if (n.link) router.push(n.link);
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        aria-label={unread ? `${label} (${plural(t.shell.unreadCount, unread, locale)})` : label}
        className="relative inline-flex size-9 items-center justify-center rounded-lg text-ink hover:bg-card-muted"
      >
        <Bell className="size-[18px]" />
        {unread > 0 ? (
          <span className="absolute right-1 top-1 inline-flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-4 text-white">
            {unread > 99 ? num(99, locale) + "+" : num(unread, locale)}
          </span>
        ) : null}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={8} className="z-50 w-[min(92vw,380px)] rounded-xl border border-line bg-card shadow-lg">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="font-serif text-[16px] font-semibold text-heading">{label}</p>
            <button type="button" onClick={markAllRead} className="inline-flex items-center gap-1 text-[12.5px] text-primary hover:underline">
              <CheckCheck className="size-3.5" /> {t.shell.markAllRead}
            </button>
          </div>
          <ul className="scrollbar-thin max-h-[60vh] overflow-y-auto py-1">
            {items === null ? (
              <li className="px-4 py-6 text-center text-[13px] text-muted">{t.shell.loading}</li>
            ) : items.length === 0 ? (
              <li className="px-4 py-8 text-center text-[13px] text-muted">{t.shell.noNotifications}</li>
            ) : (
              items.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => openItem(n)}
                    className={cn("flex w-full gap-3 px-4 py-2.5 text-left hover:bg-card-muted", !n.read_at && "bg-peach-soft/40")}
                  >
                    <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-primary")} />
                    <span className="min-w-0">
                      <span className="block text-[13.5px] text-ink">{n.title}</span>
                      {n.body ? <span className="mt-0.5 line-clamp-2 block text-[12.5px] text-muted">{n.body}</span> : null}
                      <span className="mt-0.5 block text-[11.5px] text-muted">{timeAgo(n.created_at, locale)}</span>
                    </span>
                  </button>
                </li>
              ))
            )}
          </ul>
          <div className="border-t border-line px-4 py-2.5 text-center">
            <Link href="/notifications" onClick={() => setOpen(false)} className="text-[13px] text-primary hover:underline">
              {t.shell.seeAllNotifications}
            </Link>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
