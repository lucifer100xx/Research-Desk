"use client";

import * as React from "react";
import { useEditor, EditorContent, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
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
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { saveNote } from "@/server/actions/notes";
import { cn, timeAgo } from "@/lib/utils";

type Status = "saved" | "dirty" | "saving" | "conflict" | "error";
type Conflict = { version: number; title: string; content: unknown; editedBy: string | null; updatedAt: string };

const AUTOSAVE_MS = 1200;

export function NoteEditor({
  workspaceId,
  noteId,
  initialTitle,
  initialContent,
  initialVersion,
  editable,
  people,
}: {
  workspaceId: string;
  noteId: string;
  initialTitle: string;
  initialContent: unknown;
  initialVersion: number;
  editable: boolean;
  people: Record<string, string>;
}) {
  const [title, setTitle] = React.useState(initialTitle);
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
      if (!editor) return;
      if (saving.current) {
        queued.current = true;
        return;
      }
      saving.current = true;
      // Keep saving while edits arrive mid-request, so the last keystroke always lands.
      do {
        queued.current = false;
        setStatus("saving");
        const res = await saveNote(
          workspaceId,
          noteId,
          { title: titleRef.current.trim() || "Untitled note", content: editor.getJSON(), text: editor.getText({ blockSeparator: "\n" }) },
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
          saving.current = false;
          setConflict(res.data);
          setStatus("conflict");
          return;
        }
        version.current = res.data.version;
        setSavedAt(res.data.savedAt);
        setConflict(null);
        force = false;
      } while (queued.current);
      saving.current = false;
      setStatus("saved");
    },
    [workspaceId, noteId, setStatus],
  );

  const schedule = React.useCallback(() => {
    if (statusRef.current !== "conflict") setStatus("dirty");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      // Don't keep writing over someone else's newer copy while a conflict is open.
      if (statusRef.current !== "conflict") void save();
    }, AUTOSAVE_MS);
  }, [save, setStatus]);

  const editor = useEditor({
    immediatelyRender: false,
    editable,
    extensions: [
      StarterKit.configure({ link: { openOnClick: !editable, autolink: true, protocols: ["http", "https", "mailto"] }, heading: { levels: [1, 2, 3] } }),
      Placeholder.configure({ placeholder: editable ? "Start writing. Use the toolbar or Markdown shortcuts like # and -." : "This note is empty." }),
      TaskList,
      TaskItem.configure({ nested: true }),
      TableKit.configure({ table: { resizable: false } }),
    ],
    content: (initialContent as object) ?? { type: "doc", content: [] },
    editorProps: { attributes: { class: "prose-rd min-h-[50vh] focus:outline-none", "aria-label": "Note content" } },
    onUpdate: () => schedule(),
  });
  React.useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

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
    if (!conflict || !editor) return;
    version.current = conflict.version;
    titleRef.current = conflict.title;
    setTitle(conflict.title);
    editor.commands.setContent(conflict.content as object, { emitUpdate: false });
    setConflict(null);
    setStatus("saved");
  };

  return (
    <div>
      {conflict ? (
        <div role="alert" className="mb-4 rounded-xl border border-peach bg-peach-soft p-4 text-[13.5px] text-peach-ink">
          <p className="flex items-center gap-2 font-medium">
            <AlertTriangle className="size-4" /> {conflict.editedBy ? people[conflict.editedBy] ?? "Someone" : "Someone"} saved this note {timeAgo(conflict.updatedAt)} while you were editing.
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
            setTitle(e.target.value);
            titleRef.current = e.target.value;
            schedule();
          }}
          readOnly={!editable}
          maxLength={200}
          aria-label="Note title"
          placeholder="Untitled note"
          className="min-w-0 flex-1 bg-transparent font-serif text-[28px] font-semibold text-heading placeholder:text-muted/50 focus:outline-none"
        />
        {editable ? <SaveStatus status={status} savedAt={savedAt} onRetry={() => void save()} /> : null}
      </div>

      {editable && editor ? <Toolbar editor={editor} /> : null}
      <div className={cn("rounded-xl border border-line bg-card px-5 py-4 sm:px-8 sm:py-6", !editable && "bg-card/70")}>
        <EditorContent editor={editor} />
        {!editor ? <div className="min-h-[50vh] animate-pulse rounded bg-card-muted/50" /> : null}
      </div>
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
