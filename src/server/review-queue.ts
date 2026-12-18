import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Role } from "@/lib/permissions";

export type QueueType = "resource" | "finding" | "literature_review" | "task";

export type QueueItem = {
  type: QueueType;
  id: string;
  workspaceId: string;
  title: string;
  status: string;
  contributorId: string | null;
  /** When review was last requested, or the item's last update if there is no request on record. */
  waitingSince: string;
  started: boolean;
  href: string;
};

export type ReviewWorkspace = {
  id: string;
  name: string;
  icon: string;
  color: string;
  role: Role;
  deadline: string | null;
  allowSelfReview: boolean;
};

const REVIEW_ROLES: Role[] = ["owner", "team_leader", "supervisor"];

function hrefFor(type: QueueType, ws: string, id: string) {
  const base = `/w/${ws}`;
  if (type === "resource") return `${base}/library/${id}`;
  if (type === "finding") return `${base}/findings/${id}`;
  if (type === "literature_review") return `${base}/literature/${id}`;
  return `${base}/tasks/${id}`;
}

/**
 * Everything waiting on a reviewer in the workspaces where the current user can review.
 * Runs as the signed-in user, so RLS limits it to workspaces they belong to; the role
 * filter then narrows it to the ones where they can actually make a decision.
 */
export async function loadReviewQueue(userId: string) {
  const supabase = await createClient();
  const { data: memberships } = await supabase
    .from("workspace_members")
    .select("role, workspace:workspaces(id, name, icon, color, deadline, archived_at, allow_self_review)")
    .eq("user_id", userId)
    .in("role", REVIEW_ROLES);

  const workspaces: ReviewWorkspace[] = (memberships ?? [])
    .filter((m) => m.workspace && !m.workspace.archived_at)
    .map((m) => ({
      id: m.workspace!.id,
      name: m.workspace!.name,
      icon: m.workspace!.icon,
      color: m.workspace!.color,
      deadline: m.workspace!.deadline,
      allowSelfReview: m.workspace!.allow_self_review,
      role: m.role as Role,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const ids = workspaces.map((w) => w.id);
  if (!ids.length) return { workspaces, items: [] as QueueItem[], decisions: [], people: new Map<string, string>() };

  const [resources, findings, tasks, litRequests, decisions] = await Promise.all([
    supabase.from("resources").select("id, workspace_id, title, review_status, contributor_id, updated_at")
      .in("workspace_id", ids).in("review_status", ["pending_review", "under_review"]).is("deleted_at", null),
    supabase.from("findings").select("id, workspace_id, title, status, contributor_id, updated_at")
      .in("workspace_id", ids).in("status", ["submitted", "in_review"]),
    supabase.from("tasks").select("id, workspace_id, title, status, created_by, updated_at")
      .in("workspace_id", ids).eq("status", "in_review"),
    // Literature entries have no status column; a pending review is a request with no decision after it.
    supabase.from("reviews").select("target_id, workspace_id, action, created_at")
      .in("workspace_id", ids).eq("target_type", "literature_review").order("created_at", { ascending: false }).limit(500),
    supabase.from("reviews").select("id, workspace_id, target_type, target_id, action, to_status, comment, created_at")
      .in("workspace_id", ids).eq("actor_id", userId).neq("action", "requested").order("created_at", { ascending: false }).limit(15),
  ]);

  // Latest request per target, so the queue can say how long something has been waiting.
  const queueIds = [
    ...(resources.data ?? []).map((r) => r.id),
    ...(findings.data ?? []).map((f) => f.id),
    ...(tasks.data ?? []).map((t) => t.id),
  ];
  const { data: requests } = queueIds.length
    ? await supabase.from("reviews").select("target_id, action, created_at").in("target_id", queueIds).in("action", ["requested", "started"]).order("created_at", { ascending: false })
    : { data: [] as { target_id: string; action: string; created_at: string }[] };
  const requestedAt = new Map<string, string>();
  const startedSet = new Set<string>();
  for (const r of requests ?? []) {
    if (r.action === "requested" && !requestedAt.has(r.target_id)) requestedAt.set(r.target_id, r.created_at);
  }
  for (const r of requests ?? []) {
    const req = requestedAt.get(r.target_id);
    if (r.action === "started" && req && r.created_at >= req) startedSet.add(r.target_id);
  }

  const latestLit = new Map<string, { action: string; created_at: string; workspace_id: string; requested?: string }>();
  for (const r of litRequests.data ?? []) {
    const cur = latestLit.get(r.target_id);
    if (!cur) latestLit.set(r.target_id, { action: r.action, created_at: r.created_at, workspace_id: r.workspace_id, requested: r.action === "requested" ? r.created_at : undefined });
    else if (!cur.requested && r.action === "requested") cur.requested = r.created_at;
  }
  const pendingLitIds = [...latestLit.entries()].filter(([, v]) => v.action === "requested" || v.action === "started").map(([id]) => id);
  const { data: lit } = pendingLitIds.length
    ? await supabase.from("literature_reviews").select("id, workspace_id, reviewer_id, approved_at, updated_at, resource:resources(title)").in("id", pendingLitIds).is("approved_at", null)
    : { data: [] };

  const items: QueueItem[] = [
    ...(resources.data ?? []).map((r) => ({
      type: "resource" as const, id: r.id, workspaceId: r.workspace_id, title: r.title, status: r.review_status,
      contributorId: r.contributor_id, waitingSince: requestedAt.get(r.id) ?? r.updated_at,
      started: r.review_status === "under_review" || startedSet.has(r.id), href: hrefFor("resource", r.workspace_id, r.id),
    })),
    ...(findings.data ?? []).map((f) => ({
      type: "finding" as const, id: f.id, workspaceId: f.workspace_id, title: f.title, status: f.status,
      contributorId: f.contributor_id, waitingSince: requestedAt.get(f.id) ?? f.updated_at,
      started: f.status === "in_review" || startedSet.has(f.id), href: hrefFor("finding", f.workspace_id, f.id),
    })),
    ...(tasks.data ?? []).map((t) => ({
      type: "task" as const, id: t.id, workspaceId: t.workspace_id, title: t.title, status: t.status,
      contributorId: t.created_by, waitingSince: requestedAt.get(t.id) ?? t.updated_at,
      started: startedSet.has(t.id), href: hrefFor("task", t.workspace_id, t.id),
    })),
    ...(lit ?? []).map((l) => {
      const meta = latestLit.get(l.id)!;
      return {
        type: "literature_review" as const, id: l.id, workspaceId: l.workspace_id, title: l.resource?.title ?? "Literature entry", status: "requested",
        contributorId: l.reviewer_id, waitingSince: meta.requested ?? meta.created_at,
        started: meta.action === "started", href: hrefFor("literature_review", l.workspace_id, l.id),
      };
    }),
  ].sort((a, b) => a.waitingSince.localeCompare(b.waitingSince));

  const personIds = [...new Set(items.map((i) => i.contributorId).filter((x): x is string => !!x))];
  const { data: profiles } = personIds.length
    ? await supabase.from("profiles").select("id, full_name, email").in("id", personIds)
    : { data: [] };
  const people = new Map((profiles ?? []).map((p) => [p.id, p.full_name || p.email?.split("@")[0] || "Member"]));

  // Titles for the decisions list.
  const d = decisions.data ?? [];
  const titleIds = (t: string) => d.filter((x) => x.target_type === t).map((x) => x.target_id);
  const [rT, fT, tT, lT] = await Promise.all([
    titleIds("resource").length ? supabase.from("resources").select("id, title").in("id", titleIds("resource")) : { data: [] },
    titleIds("finding").length ? supabase.from("findings").select("id, title").in("id", titleIds("finding")) : { data: [] },
    titleIds("task").length ? supabase.from("tasks").select("id, title").in("id", titleIds("task")) : { data: [] },
    titleIds("literature_review").length ? supabase.from("literature_reviews").select("id, resource:resources(title)").in("id", titleIds("literature_review")) : { data: [] },
  ]);
  const titles = new Map<string, string>([
    ...(rT.data ?? []).map((x) => [x.id, x.title] as [string, string]),
    ...(fT.data ?? []).map((x) => [x.id, x.title] as [string, string]),
    ...(tT.data ?? []).map((x) => [x.id, x.title] as [string, string]),
    ...((lT.data ?? []) as { id: string; resource: { title: string } | null }[]).map((x) => [x.id, x.resource?.title ?? "Literature entry"] as [string, string]),
  ]);

  return {
    workspaces,
    items,
    people,
    decisions: d.map((x) => ({
      ...x,
      title: titles.get(x.target_id) ?? "Removed item",
      href: titles.has(x.target_id) ? hrefFor(x.target_type as QueueType, x.workspace_id, x.target_id) : null,
    })),
  };
}
