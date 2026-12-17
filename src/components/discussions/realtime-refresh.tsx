"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { subscribeAuthed } from "@/lib/supabase/realtime";

/**
 * Re-renders the page when messages in this workspace change. Realtime respects
 * RLS, and the refreshed server render is RLS-scoped too, so nothing extra leaks.
 */
export function RealtimeRefresh({ workspaceId }: { workspaceId: string }) {
  const router = useRouter();
  React.useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const bump = () => {
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 250);
    };
    const stop = subscribeAuthed(`messages:${workspaceId}`, (ch) =>
      ch.on("postgres_changes", { event: "*", schema: "public", table: "messages", filter: `workspace_id=eq.${workspaceId}` }, bump),
    );
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [workspaceId, router]);
  return null;
}
