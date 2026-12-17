"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { removeEntry } from "@/server/actions/literature";

export function RemoveEntryButton({ workspaceId, entryId }: { workspaceId: string; entryId: string }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  return (
    <Button
      variant="danger-ghost"
      size="sm"
      disabled={pending}
      onClick={() => {
        if (!confirm("Remove this source from the review? The extracted notes for it are deleted. The source stays in the library.")) return;
        start(async () => {
          const r = await removeEntry(workspaceId, entryId);
          if (!r.ok) return void toast.error(r.error);
          toast.success("Removed from the review");
          router.push(`/w/${workspaceId}/literature`);
        });
      }}
    >
      <Trash2 /> Remove from review
    </Button>
  );
}
