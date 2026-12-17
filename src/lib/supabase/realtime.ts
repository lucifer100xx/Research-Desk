"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "./client";

/**
 * Subscribes with the signed-in user's token. Without this the socket can join
 * before the cookie session is loaded and run as `anon`, and RLS (correctly)
 * delivers nothing. Returns a cleanup function.
 */
export function subscribeAuthed(name: string, build: (channel: RealtimeChannel) => RealtimeChannel): () => void {
  const supabase = createClient();
  let channel: RealtimeChannel | null = null;
  let cancelled = false;
  void (async () => {
    const { data } = await supabase.auth.getSession();
    if (cancelled) return;
    await supabase.realtime.setAuth(data.session?.access_token ?? null);
    if (cancelled) return;
    channel = build(supabase.channel(name)).subscribe();
  })();
  const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
    void supabase.realtime.setAuth(session?.access_token ?? null);
  });
  return () => {
    cancelled = true;
    sub.subscription.unsubscribe();
    if (channel) void supabase.removeChannel(channel);
  };
}
