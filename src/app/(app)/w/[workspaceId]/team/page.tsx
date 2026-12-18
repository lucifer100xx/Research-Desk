import type { Metadata } from "next";
import { fmt, plural } from "@/lib/i18n";
import Link from "next/link";
import { Link2, Mail } from "lucide-react";
import { getWorkspaceContext, getDict, getLocale } from "@/server/session";
import { getPeopleMap } from "@/server/queries";
import { assignableRoles, canManage, ROLE_LABEL, type Role } from "@/lib/permissions";
import { cn, daysAgoIso, displayName, formatDate, timeAgo } from "@/lib/utils";
import { PageHeader } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { InviteButton, RevokeInviteButton } from "@/components/team/invite-dialog";
import { MemberMenu, RoleSelect } from "@/components/team/member-actions";
import type { Tone } from "@/lib/constants";

export const metadata: Metadata = { title: "Team Members" };

const ROLE_TONE: Record<Role, Tone> = { owner: "primary", team_leader: "peach", researcher: "sage", supervisor: "lavender", viewer: "neutral" };
const RANGES = [
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
  { value: "all", label: "All time" },
];

export default async function TeamPage({ params, searchParams }: { params: Promise<{ workspaceId: string }>; searchParams: Promise<{ range?: string }> }) {
  const { workspaceId } = await params;
  const [t, locale] = await Promise.all([getDict(), getLocale()]);
  const sp = await searchParams;
  const { supabase, user, role, workspace } = await getWorkspaceContext(workspaceId);
  const range = RANGES.some((r) => r.value === sp.range) ? sp.range! : "all";
  const from = range === "all" ? undefined : daysAgoIso(Number(range));
  const manager = canManage(role) && !workspace.archived_at;

  const [{ data: members, error }, { data: invites }, people] = await Promise.all([
    supabase.rpc("member_contributions", { p_workspace: workspaceId, ...(from ? { p_from: from } : {}) }),
    manager
      ? supabase.from("invitations").select("id, email, role, expires_at, created_at, invited_by, use_count").eq("workspace_id", workspaceId).is("accepted_at", null).is("revoked_at", null).is("declined_at", null).gt("expires_at", daysAgoIso(0)).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as { id: string; email: string | null; role: Role; expires_at: string; created_at: string; invited_by: string | null; use_count: number }[] }),
    getPeopleMap(workspaceId),
  ]);
  if (error) throw error;
  const rows = members ?? [];
  const roleOptions = assignableRoles(role);
  const canEditRole = (target: Role, uid: string) => {
    if (uid === user.id || target === "owner" || workspace.archived_at) return [];
    if (role === "owner") return roleOptions;
    if (role === "team_leader" && target !== "team_leader") return roleOptions.filter((r) => r !== "team_leader");
    return [];
  };
  const canRemove = (target: Role, uid: string) => target !== "owner" && (uid === user.id || role === "owner" || (role === "team_leader" && target !== "team_leader"));
  const base = `/w/${workspaceId}`;
  const stat = (n: number | bigint) => <span className={cn("tabular-nums", Number(n) === 0 && "text-muted/70")}>{Number(n)}</span>;

  return (
    <div>
      <PageHeader
        title={t.pages.team.title}
        description={fmt(t.pages.team.description, { members: plural(t.common.membersCount, rows.length, locale) })}
        actions={manager ? <InviteButton workspaceId={workspaceId} roles={roleOptions as Exclude<Role, "owner">[]} /> : null}
      />

      <div className="mb-4 flex flex-wrap gap-1 text-[13px]" role="group" aria-label="Time range">
        {RANGES.map((r) => (
          <Link key={r.value} href={`${base}/team${r.value === "all" ? "" : `?range=${r.value}`}`} aria-current={range === r.value ? "true" : undefined}
            className={cn("rounded-md px-3 py-1.5", range === r.value ? "bg-card font-medium text-heading ring-1 ring-line" : "text-muted hover:text-ink")}>
            {r.label}
          </Link>
        ))}
      </div>

      {/* Desktop table */}
      <Card className="hidden overflow-x-auto p-0 lg:block">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="border-b border-line bg-card-muted text-left text-[12px] text-muted">
              <th scope="col" className="px-4 py-2.5 font-medium">Member</th>
              <th scope="col" className="px-3 py-2.5 font-medium">Role</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">Sources</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">Notes</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">Findings<span className="block font-normal">submitted / verified</span></th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">Tasks done<span className="block font-normal">open</span></th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">Reviews</th>
              <th scope="col" className="px-3 py-2.5 font-medium">Last active</th>
              <th scope="col" className="w-10 px-2 py-2.5"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => {
              const name = m.full_name || m.email || "Member";
              const options = canEditRole(m.role, m.user_id);
              return (
                <tr key={m.user_id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3">
                    <Link href={`${base}/team/${m.user_id}`} className="flex items-center gap-2.5">
                      <Avatar id={m.user_id} name={name} size={32} />
                      <span className="min-w-0">
                        <span className="block font-medium text-heading hover:text-primary">{name}{m.user_id === user.id ? <span className="ml-1.5 text-[11.5px] font-normal text-muted">(you)</span> : null}</span>
                        <span className="block truncate text-[12px] text-muted">{m.email}</span>
                      </span>
                    </Link>
                  </td>
                  <td className="px-3 py-3">
                    {options.length ? <RoleSelect workspaceId={workspaceId} userId={m.user_id} role={m.role} options={options} name={name} /> : <Badge tone={ROLE_TONE[m.role]}>{ROLE_LABEL[m.role]}</Badge>}
                  </td>
                  <td className="px-3 py-3 text-right">{stat(m.resources_collected)}</td>
                  <td className="px-3 py-3 text-right">{stat(m.notes_created)}</td>
                  <td className="px-3 py-3 text-right">{stat(m.findings_submitted)} / {stat(m.findings_verified)}</td>
                  <td className="px-3 py-3 text-right">{stat(m.tasks_completed)} <span className="text-muted">· {Number(m.pending_assignments)}</span></td>
                  <td className="px-3 py-3 text-right">{stat(m.reviews_completed)}</td>
                  <td className="px-3 py-3 text-[12.5px] text-muted">{m.last_activity ? timeAgo(m.last_activity) : "No activity yet"}</td>
                  <td className="px-2 py-3">
                    <MemberMenu workspaceId={workspaceId} userId={m.user_id} name={name} isSelf={m.user_id === user.id}
                      canRemove={!workspace.archived_at && canRemove(m.role, m.user_id)} canTransfer={role === "owner" && m.user_id !== user.id && !workspace.archived_at} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      {/* Mobile and tablet cards */}
      <ul className="grid gap-3 sm:grid-cols-2 lg:hidden">
        {rows.map((m) => {
          const name = m.full_name || m.email || "Member";
          const options = canEditRole(m.role, m.user_id);
          return (
            <li key={m.user_id} className="min-w-0">
              <Card className="p-4">
                <div className="flex items-start gap-3">
                  <Avatar id={m.user_id} name={name} size={40} />
                  <div className="min-w-0 flex-1">
                    <Link href={`${base}/team/${m.user_id}`} className="block truncate font-medium text-heading">{name}{m.user_id === user.id ? " (you)" : ""}</Link>
                    <p className="truncate text-[12px] text-muted">{m.email}</p>
                    <div className="mt-1.5">{options.length ? <RoleSelect workspaceId={workspaceId} userId={m.user_id} role={m.role} options={options} name={name} /> : <Badge tone={ROLE_TONE[m.role]}>{ROLE_LABEL[m.role]}</Badge>}</div>
                  </div>
                  <MemberMenu workspaceId={workspaceId} userId={m.user_id} name={name} isSelf={m.user_id === user.id}
                    canRemove={!workspace.archived_at && canRemove(m.role, m.user_id)} canTransfer={role === "owner" && m.user_id !== user.id && !workspace.archived_at} />
                </div>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-[12px]">
                  <div><dt className="text-muted">Sources</dt><dd className="text-[15px] font-medium">{stat(m.resources_collected)}</dd></div>
                  <div><dt className="text-muted">Findings</dt><dd className="text-[15px] font-medium">{stat(m.findings_submitted)}</dd></div>
                  <div><dt className="text-muted">Tasks done</dt><dd className="text-[15px] font-medium">{stat(m.tasks_completed)}</dd></div>
                </dl>
                <p className="mt-2 text-[11.5px] text-muted">Joined {formatDate(m.joined_at)} · {m.last_activity ? `active ${timeAgo(m.last_activity)}` : "no activity yet"}</p>
              </Card>
            </li>
          );
        })}
      </ul>

      {manager ? (
        <section className="mt-8" aria-labelledby="pending-inv">
          <h2 id="pending-inv" className="mb-3 text-[18px] font-semibold">Pending invitations</h2>
          {invites?.length ? (
            <Card className="divide-y divide-line p-0">
              {invites.map((i) => (
                <div key={i.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-[13px]">
                  {i.email ? <Mail className="size-4 text-primary" /> : <Link2 className="size-4 text-primary" />}
                  <span className="min-w-0 flex-1 truncate font-medium text-heading">{i.email ?? `Shareable link${i.use_count ? ` · used ${i.use_count}×` : ""}`}</span>
                  <Badge tone={ROLE_TONE[i.role]}>{ROLE_LABEL[i.role]}</Badge>
                  <span className="text-[12px] text-muted">by {displayName(i.invited_by ? people.get(i.invited_by) : undefined)} · expires {formatDate(i.expires_at)}</span>
                  <RevokeInviteButton workspaceId={workspaceId} id={i.id} />
                </div>
              ))}
            </Card>
          ) : (
            <p className="text-[13px] text-muted">No pending invitations.</p>
          )}
        </section>
      ) : null}
    </div>
  );
}
