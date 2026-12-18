"use client";

import * as React from "react";
import { useEditor, EditorContent, useEditorState, type Editor } from "@tiptap/react";
import { getSchema, type AnyExtension } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { Collaboration } from "@tiptap/extension-collaboration";
import { CollaborationCaret } from "@tiptap/extension-collaboration-caret";
import { prosemirrorJSONToYXmlFragment } from "@tiptap/y-tiptap";
import * as Y from "yjs";
import { Awareness } from "y-protocols/awareness";
import { Placeholder } from "@tiptap/extension-placeholder";
import { TaskList } from "@tiptap/extension-task-list";
import { TaskItem } from "@tiptap/extension-task-item";
import { TableKit } from "@tiptap/extension-table";
import {
  Bold,
  Check,
  CheckSquare,
  Code2,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Loader2,
  Minus,
  Quote,
  Redo2,
  Strikethrough,
  Table as TableIcon,
  Underline as UnderlineIcon,
  Undo2,
  AlertTriangle,
  CloudOff,
  Radio,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { saveNote } from "@/server/actions/notes";
import { cn, timeAgo } from "@/lib/utils";
import { NoteChannelProvider, caretColor, fromBase64, toBase64, type LiveStatus } from "@/lib/note-collab";

type Status = "saved" | "dirty" | "saving" | "conflict" | "error";
type Conflict = { version: number; title: string; content: unknown; editedBy: string | null; updatedAt: string };

const AUTOSAVE_MS = 1200;
/** Fixed id for the starting copy, so two people opening a new note build identical histories that merge cleanly. */
const SEED_CLIENT = 1;

function baseExtensions(editable: boolean): AnyExtension[] {
  return [
    // History comes from the shared document, so undo only ever undoes your own edits.
    StarterKit.configure({ undoRedo: false, link: { openOnClick: !editable, autolink: true, protocols: ["http", "https", "mailto"] }, heading: { levels: [1, 2, 3] } }),
    Placeholder.configure({ placeholder: editable ? "Start writing. Use the toolbar or Markdown shortcuts like # and -." : "This note is empty." }),
    TaskList,
    TaskItem.configure({ nested: true }),
    TableKit.configure({ table: { resizable: false } }),
  ];
}

/** The shared document: the saved state if there is one, otherwise built from the stored content. */
function createSharedDoc(initialYdoc: string | null, content: unknown, title: string): Y.Doc {
  const doc = new Y.Doc();
  if (initialYdoc) {
    try {
      Y.applyUpdate(doc, fromBase64(initialYdoc), "seed");
      if (doc.getMap("meta").get("title") === undefined) doc.getMap("meta").set("title", title);
      return doc;
    } catch (e) {
      console.error("[note] couldn't load the shared state; rebuilding from content", e);
    }
  }
  const seed = new Y.Doc();
  seed.clientID = SEED_CLIENT;
  try {
    prosemirrorJSONToYXmlFragment(getSchema(baseExtensions(true)), (content as object) ?? { type: "doc", content: [] }, seed.getXmlFragment("default"));
  } catch (e) {
    console.error("[note] stored content didn't match the editor schema", e);
  }
  seed.getMap("meta").set("title", title);
  Y.applyUpdate(doc, Y.encodeStateAsUpdate(seed), "seed");
  seed.destroy();
  return doc;
}

type Peer = { id: string; name: string; color: string };

export function NoteEditor({
  workspaceId,
  noteId,
  initialTitle,
  initialContent,
  initialVersion,
  initialYdoc,
  epoch,
  editable,
  people,
  me,
}: {
  workspaceId: string;
  noteId: string;
  initialTitle: string;
  initialContent: unknown;
  initialVersion: number;
  initialYdoc: string | null;
  epoch: number;
  editable: boolean;
  people: Record<string, string>;
  me: { id: string; name: string };
}) {
  // Built on the client only: Awareness runs a timer that mustn't leak on the server.
  const [shared] = React.useState(() => {
    if (typeof window === "undefined") return null;
    const doc = createSharedDoc(initialYdoc, initialContent, initialTitle);
    return { doc, awareness: new Awareness(doc) };
  });
  const [live, setLive] = React.useState<LiveStatus>("connecting");
  const [peers, setPeers] = React.useState<Peer[]>([]);
  const [restored, setRestored] = React.useState(false);
  const [title, setTitle] = React.useState(() => (shared?.doc.getMap("meta").get("title") as string | undefined) ?? initialTitle);
  const [status, setStatusState] = React.useState<Status>("saved");
  const statusRef = React.useRef<Status>("saved");
  const setStatus = React.useCallback((s: Status) => {
    statusRef.current = s;
    setStatusState(s);
  }, []);
  const [savedAt, setSavedAt] = React.useState<string | null>(null);
  const [conflict, setConflict] = React.useState<Conflict | null>(null);
  const version = React.useRef(initialVersion);
  const titleRef = React.useRef(initialTitle);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const saving = React.useRef(false);
  const queued = React.useRef(false);
  const editorRef = React.useRef<Editor | null>(null);

  const save = React.useCallback(
    async (force = false) => {
      const editor = editorRef.current;
      if (!editor || !shared) return;
      if (saving.current) {
        queued.current = true;
        return;
      }
      saving.current = true;
      let merges = 0;
      // Keep saving while edits arrive mid-request, so the last keystroke always lands.
      do {
        queued.current = false;
        setStatus("saving");
        const res = await saveNote(
          workspaceId,
          noteId,
          {
            title: titleRef.current.trim() || "Untitled note",
            content: editor.getJSON(),
            text: editor.getText({ blockSeparator: "\n" }),
            ydoc: toBase64(Y.encodeStateAsUpdate(shared.doc)),
          },
          version.current,
          force,
        );
        if (!res.ok) {
          saving.current = false;
          setStatus("error");
          toast.error(res.error);
          return;
        }
        if (res.data.status === "conflict") {
          // Same shared document: fold their saved state into ours and save the union.
          if (res.data.epoch === epoch && res.data.ydoc && merges < 5) {
            merges++;
            Y.applyUpdate(shared.doc, fromBase64(res.data.ydoc), "merge");
            version.current = res.data.version;
            queued.current = true;
            continue;
          }
          // The note was replaced from outside (a version restore). Let the person choose.
          saving.current = false;
          setRestored(res.data.epoch !== epoch);
          setConflict(res.data);
          setStatus("conflict");
          return;
        }
        version.current = res.data.version;
        setSavedAt(res.data.savedAt);
        setConflict(null);
        if (force && res.data.epoch !== epoch) {
          // Kept our copy over a restore: reopen on the note's new shared document.
          window.location.reload();
          return;
        }
        force = false;
      } while (queued.current);
      saving.current = false;
      setStatus("saved");
    },
    [workspaceId, noteId, setStatus, shared, epoch],
  );

  const schedule = React.useCallback(() => {
    if (statusRef.current !== "conflict") setStatus("dirty");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      // Don't keep writing over someone else's newer copy while a conflict is open.
      if (statusRef.current !== "conflict") void save();
    }, AUTOSAVE_MS);
  }, [save, setStatus]);

  const editor = useEditor(
    {
      immediatelyRender: false,
      editable,
      extensions: shared
        ? [
            ...baseExtensions(editable),
            Collaboration.configure({ document: shared.doc, field: "default" }),
            CollaborationCaret.configure({ provider: { awareness: shared.awareness }, user: { id: me.id, name: me.name, color: caretColor(me.id) } }),
          ]
        : baseExtensions(editable),
      editorProps: { attributes: { class: "prose-rd min-h-[50vh] focus:outline-none", "aria-label": "Note content" } },
    },
    [shared],
  );
  React.useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  // Join the note's live channel. Each note version restore starts a fresh channel (the epoch).
  React.useEffect(() => {
    if (!shared) return;
    const provider = new NoteChannelProvider(shared.doc, shared.awareness, `note:${noteId}:${epoch}`, editable);
    const off = provider.onStatus(setLive);
    return () => {
      off();
      provider.destroy();
    };
  }, [shared, noteId, epoch, editable]);

  // Our own edits (typing, title, taking their copy) schedule a save. Edits arriving
  // from others are saved by their authors, so the room doesn't save in chorus.
  React.useEffect(() => {
    if (!shared || !editable) return;
    const onUpdate = (_u: Uint8Array, origin: unknown) => {
      if (origin === "seed" || origin === "merge" || origin instanceof NoteChannelProvider) return;
      schedule();
    };
    shared.doc.on("update", onUpdate);
    return () => shared.doc.off("update", onUpdate);
  }, [shared, editable, schedule]);

  // The title lives in the shared document too.
  React.useEffect(() => {
    if (!shared) return;
    const meta = shared.doc.getMap("meta");
    const onTitle = (e: Y.YMapEvent<unknown>) => {
      if (e.transaction.origin === "title") return;
      const t = (meta.get("title") as string | undefined) ?? "";
      titleRef.current = t;
      setTitle(t);
    };
    meta.observe(onTitle);
    return () => meta.unobserve(onTitle);
  }, [shared]);

  // Who else is here, one entry per person however many tabs they have open.
  React.useEffect(() => {
    if (!shared) return;
    const { awareness, doc } = shared;
    const onChange = () => {
      const seen = new Map<string, Peer>();
      awareness.getStates().forEach((state, clientId) => {
        const u = (state as { user?: { id?: string; name?: string; color?: string } }).user;
        if (clientId === doc.clientID || !u?.id || u.id === me.id) return;
        seen.set(u.id, { id: u.id, name: u.name || "Teammate", color: u.color || "#8c7b70" });
      });
      setPeers([...seen.values()]);
    };
    awareness.on("change", onChange);
    return () => awareness.off("change", onChange);
  }, [shared, me.id]);

  // Warn before leaving with unsaved changes; flush on tab hide.
  React.useEffect(() => {
    const before = (e: BeforeUnloadEvent) => {
      if (status === "dirty" || status === "saving" || status === "conflict") e.preventDefault();
    };
    const hide = () => {
      if (document.visibilityState === "hidden" && status === "dirty") void save();
    };
    window.addEventListener("beforeunload", before);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("beforeunload", before);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [status, save]);

  React.useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const takeTheirs = () => {
    // Their copy lives on a new shared document; reopening joins it.
    window.location.reload();
  };

  return (
    <div>
      {conflict ? (
        <div role="alert" className="mb-4 rounded-xl border border-peach bg-peach-soft p-4 text-[13.5px] text-peach-ink">
          <p className="flex items-center gap-2 font-medium">
            <AlertTriangle className="size-4" /> {conflict.editedBy ? people[conflict.editedBy] ?? "Someone" : "Someone"}{" "}
            {restored ? "restored an earlier version of this note" : "replaced this note"} {timeAgo(conflict.updatedAt)} while you were editing.
          </p>
          <p className="mt-1">Your changes are still here and haven&apos;t been saved. Pick which copy to keep. The other one stays in version history.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={takeTheirs}>Load their version</Button>
            <Button size="sm" onClick={() => void save(true)}>Keep mine</Button>
          </div>
        </div>
      ) : null}

      <div className="mb-3 flex items-center justify-between gap-3">
        <input
          value={title}
          onChange={(e) => {
            const v = e.target.value;
            setTitle(v);
            titleRef.current = v;
            if (shared) shared.doc.transact(() => shared.doc.getMap("meta").set("title", v), "title");
            else schedule();
          }}
          readOnly={!editable}
          maxLength={200}
          aria-label="Note title"
          placeholder="Untitled note"
          className="min-w-0 flex-1 bg-transparent font-serif text-[28px] font-semibold text-heading placeholder:text-muted/50 focus:outline-none"
        />
        <div className="flex shrink-0 flex-col items-end gap-1">
          {editable ? <SaveStatus status={status} savedAt={savedAt} onRetry={() => void save()} /> : null}
          <Presence live={live} peers={peers} />
        </div>
      </div>

      {editable && editor ? <Toolbar editor={editor} /> : null}
      <div className={cn("rounded-xl border border-line bg-card px-5 py-4 sm:px-8 sm:py-6", !editable && "bg-card/70")}>
        <EditorContent editor={editor} />
        {!editor ? <div className="min-h-[50vh] animate-pulse rounded bg-card-muted/50" /> : null}
      </div>
    </div>
  );
}

function Presence({ live, peers }: { live: LiveStatus; peers: Peer[] }) {
  if (live === "offline")
    return (
      <p className="flex items-center gap-1.5 text-[12px] text-muted" title="Changes still save; teammates see them when they reopen the note.">
        <CloudOff className="size-3.5" /> Live editing unavailable
      </p>
    );
  if (live !== "live") return null;
  return (
    <div className="flex items-center gap-2 text-[12px] text-muted" aria-live="polite">
      {peers.length ? (
        <>
          <div className="flex -space-x-1.5">
            {peers.slice(0, 4).map((p) => (
              <span
                key={p.id}
                title={p.name}
                className="grid size-6 place-items-center rounded-full border-2 border-card text-[10px] font-semibold text-white"
                style={{ background: p.color }}
              >
                {p.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
              </span>
            ))}
          </div>
          <span>
            {peers.length === 1 ? `${peers[0].name} is here` : `${peers[0].name} and ${peers.length - 1} more are here`}
          </span>
        </>
      ) : (
        <span className="flex items-center gap-1.5">
          <Radio className="size-3.5 text-sage-ink" /> Live
        </span>
      )}
    </div>
  );
}

function SaveStatus({ status, savedAt, onRetry }: { status: Status; savedAt: string | null; onRetry: () => void }) {
  return (
    <p className="flex shrink-0 items-center gap-1.5 text-[12.5px] text-muted" aria-live="polite">
      {status === "saving" ? <><Loader2 className="size-3.5 animate-spin" /> Saving…</> : null}
      {status === "dirty" ? <>Unsaved changes</> : null}
      {status === "saved" ? <><Check className="size-3.5 text-sage-ink" /> {savedAt ? `Saved ${timeAgo(savedAt)}` : "All changes saved"}</> : null}
      {status === "conflict" ? <span className="text-peach-ink">Not saved: conflict</span> : null}
      {status === "error" ? (
        <button type="button" onClick={onRetry} className="flex items-center gap-1.5 text-danger hover:underline">
          <CloudOff className="size-3.5" /> Couldn&apos;t save. Retry
        </button>
      ) : null}
    </p>
  );
}

function Toolbar({ editor }: { editor: Editor }) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      strike: e.isActive("strike"),
      h1: e.isActive("heading", { level: 1 }),
      h2: e.isActive("heading", { level: 2 }),
      h3: e.isActive("heading", { level: 3 }),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      task: e.isActive("taskList"),
      quote: e.isActive("blockquote"),
      code: e.isActive("codeBlock"),
      link: e.isActive("link"),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });
  const chain = () => editor.chain().focus();
  const btn = (label: string, icon: React.ReactNode, onClick: () => void, active?: boolean, disabled?: boolean) => (
    <button
      key={label}
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn("grid size-8 place-items-center rounded-md text-ink/80 hover:bg-card-muted disabled:opacity-40 [&_svg]:size-4", active && "bg-primary-soft text-primary")}
    >
      {icon}
    </button>
  );
  const sep = (k: string) => <span key={k} className="mx-1 h-5 w-px bg-line" aria-hidden="true" />;
  return (
    <div role="toolbar" aria-label="Formatting" className="sticky top-16 z-10 mb-2 flex flex-wrap items-center gap-0.5 rounded-xl border border-line bg-card/95 p-1 backdrop-blur">
      {btn("Bold", <Bold />, () => chain().toggleBold().run(), state.bold)}
      {btn("Italic", <Italic />, () => chain().toggleItalic().run(), state.italic)}
      {btn("Underline", <UnderlineIcon />, () => chain().toggleUnderline().run(), state.underline)}
      {btn("Strikethrough", <Strikethrough />, () => chain().toggleStrike().run(), state.strike)}
      {sep("s1")}
      {btn("Heading 1", <Heading1 />, () => chain().toggleHeading({ level: 1 }).run(), state.h1)}
      {btn("Heading 2", <Heading2 />, () => chain().toggleHeading({ level: 2 }).run(), state.h2)}
      {btn("Heading 3", <Heading3 />, () => chain().toggleHeading({ level: 3 }).run(), state.h3)}
      {sep("s2")}
      {btn("Bulleted list", <List />, () => chain().toggleBulletList().run(), state.bullet)}
      {btn("Numbered list", <ListOrdered />, () => chain().toggleOrderedList().run(), state.ordered)}
      {btn("Checklist", <CheckSquare />, () => chain().toggleTaskList().run(), state.task)}
      {btn("Quote", <Quote />, () => chain().toggleBlockquote().run(), state.quote)}
      {btn("Code block", <Code2 />, () => chain().toggleCodeBlock().run(), state.code)}
      {sep("s3")}
      {btn("Link", <LinkIcon />, () => {
        const prev = editor.getAttributes("link").href as string | undefined;
        const url = window.prompt("Link address", prev ?? "https://");
        if (url === null) return;
        if (!url.trim()) return void chain().extendMarkRange("link").unsetLink().run();
        if (!/^(https?:|mailto:)/i.test(url.trim())) return void toast.error("Use an http, https or mailto link.");
        chain().extendMarkRange("link").setLink({ href: url.trim() }).run();
      }, state.link)}
      {btn("Insert table", <TableIcon />, () => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run())}
      {btn("Divider", <Minus />, () => chain().setHorizontalRule().run())}
      {sep("s4")}
      {btn("Undo", <Undo2 />, () => chain().undo().run(), false, !state.canUndo)}
      {btn("Redo", <Redo2 />, () => chain().redo().run(), false, !state.canRedo)}
    </div>
  );
}
