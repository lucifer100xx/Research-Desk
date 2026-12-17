"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Lock, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/input";
import { createNote } from "@/server/actions/notes";
import { cn } from "@/lib/utils";

export function NewNoteForm({
  workspaceId,
  folders,
  resources,
  defaultResource,
  defaultFolder,
}: {
  workspaceId: string;
  folders: { id: string; name: string }[];
  resources: { id: string; title: string }[];
  defaultResource?: string;
  defaultFolder?: string;
}) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [visibility, setVisibility] = React.useState<"shared" | "private">("shared");
  return (
    <Card className="p-5">
      <form
        className="space-y-5"
        action={(f) =>
          start(async () => {
            const res = await createNote({
              workspaceId,
              title: String(f.get("title") ?? ""),
              visibility,
              folderId: (f.get("folder") as string) || null,
              resourceId: (f.get("resource") as string) || null,
            });
            if (!res.ok) return void toast.error(res.error);
            router.push(`/w/${workspaceId}/notes/${res.data.id}`);
          })
        }
      >
        <Field label="Title" htmlFor="note-title">
          <Input id="note-title" name="title" placeholder="e.g. Notes on Chen & Kumar (2024)" maxLength={200} autoFocus />
        </Field>
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium text-heading">Who can see it</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {([
              { v: "shared", icon: Users, label: "Shared with the workspace", hint: "Members can read it; editors can change it." },
              { v: "private", icon: Lock, label: "Only me", hint: "A private draft. You can share it later." },
            ] as const).map(({ v, icon: Icon, label, hint }) => (
              <label key={v} className={cn("flex cursor-pointer gap-3 rounded-xl border p-3", visibility === v ? "border-primary bg-primary-soft/60" : "border-line bg-card hover:border-line-strong")}>
                <input type="radio" name="visibility" value={v} checked={visibility === v} onChange={() => setVisibility(v)} className="sr-only" />
                <Icon className="mt-0.5 size-4 text-primary" />
                <span>
                  <span className="block text-[14px] font-medium text-heading">{label}</span>
                  <span className="block text-[12.5px] text-muted">{hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Folder" htmlFor="note-folder">
            <Select id="note-folder" name="folder" defaultValue={defaultFolder ?? ""}>
              <option value="">No folder</option>
              {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </Select>
          </Field>
          <Field label="About a resource" htmlFor="note-resource" hint="Optional. Shows the note on that resource's page.">
            <Select id="note-resource" name="resource" defaultValue={defaultResource ?? ""}>
              <option value="">None</option>
              {resources.map((r) => <option key={r.id} value={r.id}>{r.title.length > 70 ? r.title.slice(0, 70) + "…" : r.title}</option>)}
            </Select>
          </Field>
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => router.back()}>Cancel</Button>
          <Button type="submit" disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : null} Create note</Button>
        </div>
      </form>
    </Card>
  );
}
