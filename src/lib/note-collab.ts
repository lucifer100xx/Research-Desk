"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import * as Y from "yjs";
import { type Awareness, applyAwarenessUpdate, encodeAwarenessUpdate, removeAwarenessStates } from "y-protocols/awareness";
import { createClient } from "@/lib/supabase/client";

export function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function fromBase64(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export type LiveStatus = "connecting" | "live" | "offline";

/** Colours for other people's cursors. Each sits at 3:1 or more against the light and dark card. */
export const CARET_COLORS = ["#b5552f", "#2f6fb0", "#0f8a72", "#8a52b8", "#b0761a", "#b8436d"];

export function caretColor(userId: string) {
  let h = 0;
  for (let i = 0; i < userId.length; i++) h = (h * 31 + userId.charCodeAt(i)) >>> 0;
  return CARET_COLORS[h % CARET_COLORS.length];
}

/**
 * Carries a Yjs document and its awareness over a private Supabase Realtime channel.
 * The database's RLS on realtime.messages decides who can join and who can send,
 * so a guessed note id gets nothing. The channel only relays: the notes table stays
 * the source of truth, and saves merge through it if a message is ever missed.
 */
export class NoteChannelProvider {
  private channel: RealtimeChannel | null = null;
  private supabase = createClient();
  private pending: Uint8Array[] = [];
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;
  private listeners = new Set<(s: LiveStatus) => void>();
  status: LiveStatus = "connecting";

  constructor(
    readonly doc: Y.Doc,
    readonly awareness: Awareness,
    private topic: string,
    private canSend: boolean,
  ) {
    doc.on("update", this.onDocUpdate);
    this.awareness.on("update", this.onAwarenessUpdate);
    if (typeof window !== "undefined") window.addEventListener("pagehide", this.leave);
    void this.connect();
  }

  onStatus(fn: (s: LiveStatus) => void) {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }

  private setStatus(s: LiveStatus) {
    if (this.status === s) return;
    this.status = s;
    for (const fn of this.listeners) fn(s);
  }

  private async connect() {
    const { data } = await this.supabase.auth.getSession();
    if (this.destroyed) return;
    await this.supabase.realtime.setAuth(data.session?.access_token ?? null);
    if (this.destroyed) return;
    const ch = this.supabase.channel(this.topic, { config: { private: true, broadcast: { self: false, ack: false } } });
    ch.on("broadcast", { event: "update" }, ({ payload }) => {
      if (typeof payload?.u === "string") Y.applyUpdate(this.doc, fromBase64(payload.u), this);
    })
      .on("broadcast", { event: "sync-req" }, ({ payload }) => {
        // Someone joined: send what they're missing, and our cursor.
        if (!this.canSend || typeof payload?.sv !== "string") return;
        const diff = Y.encodeStateAsUpdate(this.doc, fromBase64(payload.sv));
        if (diff.length > 2) this.send("update", { u: toBase64(diff) });
        this.sendAwareness([this.doc.clientID]);
      })
      .on("broadcast", { event: "awareness" }, ({ payload }) => {
        if (typeof payload?.a === "string") applyAwarenessUpdate(this.awareness, fromBase64(payload.a), this);
      });
    ch.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        this.setStatus("live");
        this.send("sync-req", { sv: toBase64(Y.encodeStateVector(this.doc)) });
        this.sendAwareness([this.doc.clientID]);
        this.flush();
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        this.setStatus("offline");
      }
    });
    this.channel = ch;
  }

  private send(event: string, payload: Record<string, string>) {
    if (!this.channel || this.status !== "live") return false;
    void this.channel.send({ type: "broadcast", event, payload });
    return true;
  }

  private onDocUpdate = (update: Uint8Array, origin: unknown) => {
    // Only relay our own edits; anything that came from the channel or a save merge is already shared.
    if (origin === this || !this.canSend || origin === "seed" || origin === "merge") return;
    this.pending.push(update);
    if (!this.flushTimer) this.flushTimer = setTimeout(() => this.flush(), 40);
  };

  private flush() {
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.flushTimer = null;
    if (!this.pending.length || this.status !== "live") return;
    const merged = Y.mergeUpdates(this.pending);
    this.pending = [];
    this.send("update", { u: toBase64(merged) });
  }

  private onAwarenessUpdate = ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }, origin: unknown) => {
    if (origin === this) return;
    this.sendAwareness([...added, ...updated, ...removed]);
  };

  private sendAwareness(clients: number[]) {
    if (!clients.length) return;
    this.send("awareness", { a: toBase64(encodeAwarenessUpdate(this.awareness, clients)) });
  }

  /**
   * Tells the room we've gone, then keeps our own state locally so a remount (React's
   * dev double-mount, a back/forward cache restore) carries on with name and cursor intact.
   */
  private leave = () => {
    const mine = this.awareness.getLocalState();
    this.awareness.off("update", this.onAwarenessUpdate);
    removeAwarenessStates(this.awareness, [this.doc.clientID], "local");
    this.sendAwareness([this.doc.clientID]);
    if (mine) this.awareness.setLocalState(mine);
    if (!this.destroyed) this.awareness.on("update", this.onAwarenessUpdate);
  };

  destroy() {
    this.flush();
    this.destroyed = true;
    this.leave();
    if (typeof window !== "undefined") window.removeEventListener("pagehide", this.leave);
    this.doc.off("update", this.onDocUpdate);
    this.awareness.off("update", this.onAwarenessUpdate);
    if (this.channel) void this.supabase.removeChannel(this.channel);
    this.listeners.clear();
  }
}
