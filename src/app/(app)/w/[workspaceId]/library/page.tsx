import { daysAgoIso } from "@/lib/utils";
import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Upload } from "lucide-react";
import { getWorkspaceContext, getDict } from "@/server/session";
import { getFolders, getMembers, getResearchQuestions, getTags } from "@/server/queries";
import { PageHeader } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { canEdit, canManage } from "@/lib/permissions";
import type { ResourceType } from "@/lib/constants";
import { LibraryView, type LibraryRow } from "./library-view";
import { LibraryToolbar } from "./library-toolbar";

export const metadata: Metadata = { title: "Research Library" };

const GROUPS: Record<string, ResourceType[]> = {
  papers: ["paper", "pdf", "journal_article", "book", "report"],
  datasets: ["dataset", "spreadsheet"],
  notes: ["note", "document"],
  links: ["website", "video", "code"],
  media: ["image", "audio", "other"],
};

const PAGE_SIZE = 25;

function tsquery(q: string) {
  const words = q.toLowerCase().split(/\s+/).map((w) => w.replace(/[&|!():*<>'\\]/g, "")).filter(Boolean).slice(0, 8);
  return words.map((w) => `'${w}':*`).join(" & ");
}

type SP = { q?: string; group?: string; type?: string; status?: string; by?: string; folder?: string; tag?: string; rq?: string; scope?: string; sort?: string; view?: string; page?: string };

export default async function LibraryPage({ params, searchParams }: { params: Promise<{ workspaceId: string }>; searchParams: Promise<SP> }) {
  const { workspaceId } = await params;
  const t = await getDict();
  const sp = await searchParams;
  const { supabase, user, role, workspace } = await getWorkspaceContext(workspaceId);
  const [members, folders, tags, questions] = await Promise.all([getMembers(workspaceId), getFolders(workspaceId), getTags(workspaceId), getResearchQuestions(workspaceId)]);

  const scope = sp.scope ?? "all";
  const view = sp.view === "cards" || sp.view === "folders" || sp.view === "members" ? sp.view : "table";
  const page = Math.max(1, Number(sp.page) || 1);

  // Ids constrained by bookmarks or tags.
  let idFilter: string[] | null = null;
  if (scope === "favorites") {
    const { data } = await supabase.from("resource_bookmarks").select("resource_id").eq("workspace_id", workspaceId).eq("user_id", user.id);
    idFilter = (data ?? []).map((b) => b.resource_id);
  }
  if (sp.tag) {
    const { data } = await supabase.from("resource_tags").select("resource_id").eq("tag_id", sp.tag);
    const tagged = (data ?? []).map((t) => t.resource_id);
    idFilter = idFilter ? idFilter.filter((id) => tagged.includes(id)) : tagged;
  }

  let query = supabase
    .from("resources")
    .select("id, title, type, authors, year, journal, doi, url, review_status, contributor_id, created_at, updated_at, is_pinned, folder_id, research_question_id, relevance, archived_at, deleted_at", { count: "exact" })
    .eq("workspace_id", workspaceId);

  if (scope === "trash") query = query.not("deleted_at", "is", null);
  else {
    query = query.is("deleted_at", null);
    query = scope === "archived" ? query.not("archived_at", "is", null) : query.is("archived_at", null);
  }
  if (scope === "pending") query = query.in("review_status", ["pending_review", "under_review"]);
  if (scope === "verified") query = query.eq("review_status", "verified");
  if (scope === "recent") query = query.gte("created_at", daysAgoIso(14));
  if (sp.status) query = query.eq("review_status", sp.status as never);
  if (sp.group && GROUPS[sp.group]) query = query.in("type", GROUPS[sp.group]);
  if (sp.type) query = query.eq("type", sp.type as ResourceType);
  if (sp.by) query = query.eq("contributor_id", sp.by);
  if (sp.folder) query = query.eq("folder_id", sp.folder);
  if (sp.rq) query = query.eq("research_question_id", sp.rq);
  if (idFilter) query = query.in("id", idFilter.length ? idFilter : ["00000000-0000-0000-0000-000000000000"]);
  const tsq = sp.q ? tsquery(sp.q) : "";
  if (tsq) query = query.textSearch("search", tsq, { config: "simple" });

  switch (sp.sort) {
    case "oldest": query = query.order("created_at", { ascending: true }); break;
    case "title": query = query.order("title", { ascending: true }); break;
    case "year": query = query.order("year", { ascending: false, nullsFirst: false }); break;
    case "updated": query = query.order("updated_at", { ascending: false }); break;
    default: query = query.order("is_pinned", { ascending: false }).order("created_at", { ascending: false });
  }
  const pageSize = view === "members" || view === "folders" ? 200 : PAGE_SIZE;
  query = query.range((page - 1) * pageSize, page * pageSize - 1);

  const [{ data: rows, count }, { data: typeRows }] = await Promise.all([
    query,
    supabase.from("resources").select("type").eq("workspace_id", workspaceId).is("deleted_at", null).is("archived_at", null),
  ]);
  const ids = (rows ?? []).map((r) => r.id);
  const [{ data: rtags }, { data: marks }, { data: fileRows }] = ids.length
    ? await Promise.all([
        supabase.from("resource_tags").select("resource_id, tag:tags(id, name)").in("resource_id", ids),
        supabase.from("resource_bookmarks").select("resource_id").eq("user_id", user.id).in("resource_id", ids),
        supabase.from("resource_files").select("resource_id").in("resource_id", ids),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }];

  const starred = new Set((marks ?? []).map((m) => m.resource_id));
  const tagMap = new Map<string, { id: string; name: string }[]>();
  (rtags ?? []).forEach((t) => t.tag && tagMap.set(t.resource_id, [...(tagMap.get(t.resource_id) ?? []), t.tag]));
  const fileCount = new Map<string, number>();
  (fileRows ?? []).forEach((f) => fileCount.set(f.resource_id, (fileCount.get(f.resource_id) ?? 0) + 1));

  const groupCounts: Record<string, number> = { all: typeRows?.length ?? 0 };
  for (const [g, types] of Object.entries(GROUPS)) groupCounts[g] = (typeRows ?? []).filter((r) => types.includes(r.type)).length;

  const list: LibraryRow[] = (rows ?? []).map((r) => ({
    ...r,
    tags: tagMap.get(r.id) ?? [],
    starred: starred.has(r.id),
    files: fileCount.get(r.id) ?? 0,
    mine: r.contributor_id === user.id,
  }));

  const editable = canEdit(role) && !workspace.archived_at;
  return (
    <div>
      <PageHeader
        title={t.pages.library.title}
        description={t.pages.library.description}
        actions={
          editable ? (
            <>
              <Button asChild variant="secondary"><Link href={`/w/${workspaceId}/citations?import=1`}><Upload /> {t.libraryPage.importBib}</Link></Button>
              <Button asChild><Link href={`/w/${workspaceId}/library/new`}><Plus /> {t.addResource}</Link></Button>
            </>
          ) : null
        }
      />
      <LibraryToolbar
        groupCounts={groupCounts}
        members={members.map((m) => ({ id: m.user_id, name: m.full_name || m.email || t.libraryPage.member }))}
        folders={folders}
        tags={tags}
        questions={questions}
      />
      <LibraryView
        workspaceId={workspaceId}
        rows={list}
        total={count ?? 0}
        page={page}
        pageSize={pageSize}
        view={view}
        scope={scope}
        people={Object.fromEntries(members.map((m) => [m.user_id, m.full_name || m.email || "Member"]))}
        folders={folders}
        canEdit={editable}
        canManage={canManage(role)}
        filtered={!!(sp.q || sp.group || sp.type || sp.status || sp.by || sp.folder || sp.tag || sp.rq || scope !== "all")}
      />
    </div>
  );
}
