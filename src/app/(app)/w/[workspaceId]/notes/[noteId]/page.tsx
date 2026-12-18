import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getWorkspaceContext, isUuid } from "@/server/session";
import { getFolders, getMembers, getPeopleMap } from "@/server/queries";
import { canManage, canParticipate, canReview } from "@/lib/permissions";
import { displayName } from "@/lib/utils";
import { NoteEditor } from "@/components/notes/note-editor";
import { NoteSide } from "@/components/notes/note-side";
import { CommentThread } from "@/components/comments/comment-thread";

type Params = { workspaceId: string; noteId: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { workspaceId, noteId } = await params;
  if (!isUuid(noteId)) return { title: "Note" };
  const { supabase } = await getWorkspaceContext(workspaceId);
  const { data } = await supabase.from("notes").select("title").eq("id", noteId).maybeSingle();
  return { title: data?.title ?? "Note" };
}

export default async function NotePage({ params }: { params: Promise<Params> }) {
  const { workspaceId, noteId } = await params;
  if (!isUuid(noteId)) notFound();
  const { supabase, user, role, workspace } = await getWorkspaceContext(workspaceId);
  // RLS hides other people's private notes, so a missing row and a private one look the same.
  const { data: n } = await supabase
    .from("notes")
    .select("*, resource:resources(id, title)")
    .eq("id", noteId)
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (!n) notFound();

  const [{ data: versions }, { data: comments }, { data: resources }, folders, members, people] = await Promise.all([
    supabase.from("note_versions").select("id, version, title, content_text, edited_by, created_at").eq("note_id", noteId).order("created_at", { ascending: false }).limit(50),
    supabase.from("comments").select("id, author_id, body, parent_id, is_feedback, created_at, edited_at").eq("target_type", "note").eq("target_id", noteId).is("deleted_at", null).order("created_at"),
    supabase.from("resources").select("id, title").eq("workspace_id", workspaceId).is("deleted_at", null).order("created_at", { ascending: false }).limit(300),
    getFolders(workspaceId, "notes"),
    getMembers(workspaceId),
    getPeopleMap(workspaceId),
  ]);

  const archived = !!workspace.archived_at;
  const isAuthor = n.author_id === user.id;
  const editable = canParticipate(role) && !archived && !n.deleted_at;
  const base = `/w/${workspaceId}`;
  const names = Object.fromEntries(members.map((m) => [m.user_id, displayName(m)]));

  return (
    <div className="mx-auto max-w-6xl">
      <nav aria-label="Breadcrumb" className="mb-3 text-[12.5px] text-muted">
        <Link href={`${base}/notes`} className="hover:text-ink">Research Notes</Link>
      </nav>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0 space-y-10">
          <NoteEditor
            // A restore starts a new shared document, so remount on a new epoch.
            key={`${n.id}:${n.collab_epoch}`}
            workspaceId={workspaceId}
            noteId={n.id}
            initialTitle={n.title}
            initialContent={n.content}
            initialVersion={n.version}
            initialYdoc={n.ydoc}
            epoch={n.collab_epoch}
            editable={editable}
            people={names}
            me={{ id: user.id, name: names[user.id] ?? "You" }}
          />
          {n.visibility === "shared" ? (
            <section>
              <h2 className="mb-3 text-[17px] font-semibold">Comments</h2>
              <CommentThread
                workspaceId={workspaceId}
                targetType="note"
                targetId={noteId}
                comments={(comments ?? []).map((c) => ({ ...c, author_name: displayName(c.author_id ? people.get(c.author_id) : undefined) }))}
                currentUserId={user.id}
                people={members.map((m) => ({ id: m.user_id, name: displayName(m) }))}
                canComment={canParticipate(role) && !archived}
                canGiveFeedback={canReview(role)}
                canModerate={canManage(role)}
                path={`${base}/notes/${noteId}`}
              />
            </section>
          ) : (
            <p className="text-[12.5px] text-muted">Comments are available once the note is shared.</p>
          )}
        </div>
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <NoteSide
            workspaceId={workspaceId}
            noteId={noteId}
            isAuthor={isAuthor}
            canEdit={editable}
            canDelete={!archived && (isAuthor || canManage(role))}
            visibility={n.visibility as "private" | "shared"}
            folderId={n.folder_id}
            resource={n.resource}
            pinned={n.is_pinned}
            deleted={!!n.deleted_at}
            folders={folders}
            resources={resources ?? []}
            versions={(versions ?? []).map((v) => ({ ...v, edited_by_name: displayName(v.edited_by ? people.get(v.edited_by) : undefined) }))}
            authorName={displayName(n.author_id ? people.get(n.author_id) : undefined)}
            createdAt={n.created_at}
          />
        </aside>
      </div>
    </div>
  );
}
