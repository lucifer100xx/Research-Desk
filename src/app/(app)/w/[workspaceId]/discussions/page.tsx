import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Hash, Megaphone, MessagesSquare, Search, X } from "lucide-react";
import { getWorkspaceContext, isUuid, getDict } from "@/server/session";
import { getMembers, getPeopleMap } from "@/server/queries";
import { canManage, canParticipate } from "@/lib/permissions";
import { cn, displayName } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { RealtimeRefresh } from "@/components/discussions/realtime-refresh";
import { ScrollPane } from "@/components/discussions/scroll-pane";
import { Composer } from "@/components/discussions/composer";
import { MessageItem, type MessageRow } from "@/components/discussions/message-item";
import { NewChannelButton } from "@/components/discussions/new-channel-button";

export const metadata: Metadata = { title: "Discussions" };

type SP = { channel?: string; thread?: string; filter?: string; q?: string };
const KIND_ORDER = { general: 0, announcements: 1, topic: 2 } as const;
const SELECT = "id, author_id, body, created_at, edited_at, deleted_at, is_pinned, is_decision, parent_id, resource:resources(id, title)";

export default async function DiscussionsPage({ params, searchParams }: { params: Promise<{ workspaceId: string }>; searchParams: Promise<SP> }) {
  const { workspaceId } = await params;
  const t = await getDict();
  const sp = await searchParams;
  const { supabase, user, role, workspace } = await getWorkspaceContext(workspaceId);
  const base = `/w/${workspaceId}/discussions`;

  const { data: channelRows } = await supabase.from("channels").select("id, name, topic, kind, archived_at").eq("workspace_id", workspaceId).is("archived_at", null);
  const channels = (channelRows ?? []).sort((a, b) => KIND_ORDER[a.kind as keyof typeof KIND_ORDER] - KIND_ORDER[b.kind as keyof typeof KIND_ORDER] || a.name.localeCompare(b.name));
  const channel = channels.find((c) => c.id === sp.channel) ?? channels[0];
  if (!channel) return <p className="text-muted">No channels yet.</p>;

  const filter = sp.filter === "pinned" || sp.filter === "decisions" ? sp.filter : null;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const tsq = q.split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}]/gu, "")).filter(Boolean).map((w) => `${w}:*`).join(" & ");

  let rootsQ = supabase.from("messages").select(SELECT).eq("channel_id", channel.id).order("created_at", { ascending: false }).limit(100);
  if (!tsq) rootsQ = rootsQ.is("parent_id", null);
  if (filter === "pinned") rootsQ = rootsQ.eq("is_pinned", true);
  if (filter === "decisions") rootsQ = rootsQ.eq("is_decision", true);
  if (tsq) rootsQ = rootsQ.textSearch("search", tsq, { config: "simple" }).is("deleted_at", null);

  const threadId = isUuid(sp.thread) ? sp.thread : null;
  const [{ data: rootsDesc }, { data: thread }, members, people, { data: resources }] = await Promise.all([
    rootsQ,
    threadId ? supabase.from("messages").select(SELECT).eq("channel_id", channel.id).or(`id.eq.${threadId},parent_id.eq.${threadId}`).order("created_at") : Promise.resolve({ data: null }),
    getMembers(workspaceId),
    getPeopleMap(workspaceId),
    supabase.from("resources").select("id, title").eq("workspace_id", workspaceId).is("deleted_at", null).order("created_at", { ascending: false }).limit(300),
  ]);
  const roots = (rootsDesc ?? []).reverse();
  const rootIds = roots.filter((r) => !r.parent_id).map((r) => r.id);
  const { data: replies } = rootIds.length ? await supabase.from("messages").select("parent_id, created_at").in("parent_id", rootIds).is("deleted_at", null) : { data: [] };
  const replyInfo = new Map<string, { n: number; last: string }>();
  for (const r of replies ?? []) {
    const cur = replyInfo.get(r.parent_id!);
    replyInfo.set(r.parent_id!, { n: (cur?.n ?? 0) + 1, last: !cur || r.created_at > cur.last ? r.created_at : cur.last });
  }
  const toRow = (m: NonNullable<typeof rootsDesc>[number]): MessageRow => ({
    ...m,
    author_name: displayName(m.author_id ? people.get(m.author_id) : undefined),
    reply_count: replyInfo.get(m.id)?.n ?? 0,
    last_reply_at: replyInfo.get(m.id)?.last ?? null,
  });
  const mentionPeople = members.map((m) => ({ id: m.user_id, name: m.full_name || m.email || "Member" }));
  const archived = !!workspace.archived_at;
  const participant = canParticipate(role) && !archived;
  const leader = role === "owner" || role === "team_leader" || role === "supervisor";
  const rootDisabled = !participant
    ? archived ? "This workspace is archived." : "Viewers can read discussions but not post."
    : channel.kind === "announcements" && !leader ? "Only leaders and supervisors post announcements. You can reply in threads." : null;
  const qs = (patch: Record<string, string | null>) => {
    const n = new URLSearchParams();
    const merged: Record<string, string | null> = { channel: channel.id, filter, q: q || null, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) n.set(k, v);
    return `${base}?${n}`;
  };
  const threadRoot = thread?.find((m) => m.id === threadId);
  const threadReplies = (thread ?? []).filter((m) => m.parent_id === threadId);
  const Icon = (k: string) => (k === "announcements" ? Megaphone : Hash);

  return (
    <div className="flex flex-col gap-4 lg:h-[calc(100dvh-7.5rem)] lg:flex-row">
      <RealtimeRefresh workspaceId={workspaceId} />

      {/* Channels */}
      <aside className={cn("shrink-0 lg:w-56", threadRoot && "max-lg:hidden")}>
        <h1 className="mb-2 font-serif text-[22px] font-semibold text-heading">{t.pages.discussions.title}</h1>
        <nav aria-label="Channels" className="scrollbar-thin -mx-1 flex gap-1 overflow-x-auto px-1 lg:flex-col lg:overflow-visible">
          {channels.map((c) => {
            const I = Icon(c.kind);
            return (
              <Link key={c.id} href={`${base}?channel=${c.id}`} aria-current={c.id === channel.id ? "page" : undefined}
                className={cn("flex shrink-0 items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13.5px]", c.id === channel.id ? "bg-primary-soft font-medium text-heading" : "text-ink/80 hover:bg-card-muted")}>
                <I className="size-4 shrink-0 text-muted" /> <span className="truncate">{c.name}</span>
              </Link>
            );
          })}
        </nav>
        {participant ? <div className="mt-2"><NewChannelButton workspaceId={workspaceId} /></div> : null}
      </aside>

      {/* Channel */}
      <Card className={cn("flex min-h-[60vh] min-w-0 flex-1 flex-col p-0 lg:min-h-0", threadRoot && "max-lg:hidden")}>
        <header className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
          <div className="min-w-0 flex-1">
            <h2 className="flex items-center gap-1.5 text-[17px] font-semibold">{channel.kind === "announcements" ? <Megaphone className="size-4 text-primary" /> : <Hash className="size-4 text-primary" />}{channel.name}</h2>
            {channel.topic ? <p className="truncate text-[12.5px] text-muted">{channel.topic}</p> : null}
          </div>
          <div className="flex items-center gap-1 text-[12.5px]">
            {[{ v: null, l: "All" }, { v: "pinned", l: "Pinned" }, { v: "decisions", l: "Decisions" }].map((f) => (
              <Link key={f.l} href={qs({ filter: f.v, thread: null })} aria-current={filter === f.v ? "true" : undefined}
                className={cn("rounded-md px-2 py-1", filter === f.v ? "bg-card-muted font-medium text-heading" : "text-muted hover:text-ink")}>{f.l}</Link>
            ))}
          </div>
          <form action={base} className="relative w-full sm:w-52">
            <input type="hidden" name="channel" value={channel.id} />
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
            <input name="q" defaultValue={q} placeholder="Search this channel" aria-label="Search this channel" className="h-8 w-full rounded-md border border-line bg-card pl-8 pr-2 text-[13px] focus:border-primary focus:outline-none" />
          </form>
        </header>
        {q ? (
          <p className="flex items-center gap-2 border-b border-line bg-card-muted px-4 py-1.5 text-[12.5px]">
            {roots.length} result{roots.length === 1 ? "" : "s"} for “{q}”
            <Link href={qs({ q: null })} className="ml-auto flex items-center gap-1 text-muted hover:text-ink"><X className="size-3.5" /> Clear</Link>
          </p>
        ) : null}
        <ScrollPane count={roots.length} label={`Messages in ${channel.name}`} className="flex-1 py-2 max-lg:max-h-[60vh]">
          {roots.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-6 py-12 text-center text-muted">
              <MessagesSquare className="mb-2 size-8 stroke-[1.4] text-primary" />
              <p className="text-[14px]">{q || filter ? "Nothing here." : "No messages yet. Start the conversation."}</p>
            </div>
          ) : (
            roots.map((m) => (
              <MessageItem key={m.id} m={toRow(m)} workspaceId={workspaceId} currentUserId={user.id} canModerate={canManage(role)} people={mentionPeople}
                threadHref={m.parent_id ? qs({ thread: m.parent_id, q: null }) : qs({ thread: m.id })} />
            ))
          )}
        </ScrollPane>
        <div className="border-t border-line p-3">
          <Composer workspaceId={workspaceId} channelId={channel.id} people={mentionPeople} resources={resources ?? []} placeholder={`Message #${channel.name}`} disabledReason={rootDisabled} />
        </div>
      </Card>

      {/* Thread */}
      {threadRoot ? (
        <Card className="flex min-h-[60vh] min-w-0 flex-col p-0 lg:min-h-0 lg:w-[380px] lg:shrink-0">
          <header className="flex items-center gap-2 border-b border-line px-4 py-3">
            <Link href={qs({ thread: null })} className="text-muted hover:text-ink lg:hidden" aria-label="Back to channel"><ArrowLeft className="size-4" /></Link>
            <h2 className="flex-1 text-[16px] font-semibold">Thread</h2>
            <Link href={qs({ thread: null })} className="hidden text-muted hover:text-ink lg:block" aria-label="Close thread"><X className="size-4" /></Link>
          </header>
          <ScrollPane count={threadReplies.length} label="Thread replies" className="flex-1 py-2 max-lg:max-h-[60vh]">
            <MessageItem m={toRow(threadRoot)} workspaceId={workspaceId} currentUserId={user.id} canModerate={canManage(role)} people={mentionPeople} />
            <p className="px-4 py-1.5 text-[11.5px] uppercase tracking-wide text-muted">{threadReplies.length} repl{threadReplies.length === 1 ? "y" : "ies"}</p>
            {threadReplies.map((m) => (
              <MessageItem key={m.id} compact m={{ ...toRow(m), reply_count: 0 }} workspaceId={workspaceId} currentUserId={user.id} canModerate={canManage(role)} people={mentionPeople} />
            ))}
          </ScrollPane>
          <div className="border-t border-line p-3">
            <Composer workspaceId={workspaceId} channelId={channel.id} parentId={threadRoot.id} people={mentionPeople} resources={resources ?? []} placeholder="Reply in thread"
              disabledReason={participant ? (threadRoot.deleted_at ? "This message was deleted." : null) : "You can read this thread but not reply."} />
          </div>
        </Card>
      ) : null}
    </div>
  );
}
