import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { admin, cleanup, makeUser, makeWorkspace, rlsEnabled, type Db, type TestUser } from "./helpers";

const doc = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Hello" }] }] };

async function join(db: Db, topic: string, onPing?: (p: unknown) => void): Promise<{ status: string; channel: RealtimeChannel }> {
  const { data } = await db.auth.getSession();
  await db.realtime.setAuth(data.session?.access_token ?? null);
  const channel = db.channel(topic, { config: { private: true, broadcast: { self: false } } });
  if (onPing) channel.on("broadcast", { event: "ping" }, ({ payload }) => onPing(payload));
  const status = await new Promise<string>((resolve) => {
    const t = setTimeout(() => resolve("TIMED_OUT"), 8000);
    channel.subscribe((s) => {
      if (s === "SUBSCRIBED" || s === "CHANNEL_ERROR" || s === "TIMED_OUT") {
        clearTimeout(t);
        resolve(s);
      }
    });
  });
  return { status, channel };
}

describe.skipIf(!rlsEnabled)("live note channels", () => {
  let owner: TestUser, researcher: TestUser, viewer: TestUser, outsider: TestUser;
  let ws: string, otherWs: string, sharedNote: string, privateNote: string;
  const channels: { db: Db; channel: RealtimeChannel }[] = [];
  const track = (db: Db, r: { status: string; channel: RealtimeChannel }) => (channels.push({ db, channel: r.channel }), r.status);

  beforeAll(async () => {
    [owner, researcher, viewer, outsider] = await Promise.all(["owner", "researcher", "viewer", "outsider"].map(makeUser));
    ws = await makeWorkspace(owner, [[researcher, "researcher"], [viewer, "viewer"]]);
    otherWs = await makeWorkspace(outsider);
    const mk = async (visibility: string) => {
      const { data, error } = await owner.db
        .from("notes")
        .insert({ workspace_id: ws, title: `Note ${visibility}`, content: doc, content_text: "Hello", author_id: owner.id, visibility })
        .select("id")
        .single();
      if (error) throw error;
      return data.id;
    };
    sharedNote = await mk("shared");
    privateNote = await mk("private");
  });
  afterAll(async () => {
    for (const { db, channel } of channels) await db.removeChannel(channel);
    await cleanup([owner, researcher, viewer, outsider], [ws, otherWs]);
  });

  it("lets members join a shared note's channel and keeps outsiders out", async () => {
    expect(track(researcher.db, await join(researcher.db, `note:${sharedNote}:0`))).toBe("SUBSCRIBED");
    expect(track(outsider.db, await join(outsider.db, `note:${sharedNote}:0`))).toBe("CHANNEL_ERROR");
  });

  it("keeps a private note's channel to its author", async () => {
    expect(track(owner.db, await join(owner.db, `note:${privateNote}:0`))).toBe("SUBSCRIBED");
    expect(track(researcher.db, await join(researcher.db, `note:${privateNote}:0`))).toBe("CHANNEL_ERROR");
  });

  it("refuses topics that aren't a well-formed note channel", async () => {
    // Refused either outright or by never completing the join; never subscribed.
    expect(track(researcher.db, await join(researcher.db, `note:${sharedNote}`))).not.toBe("SUBSCRIBED");
    expect(track(researcher.db, await join(researcher.db, `note:not-a-uuid:0`))).not.toBe("SUBSCRIBED");
  });

  it("relays editors' changes, and only editors'", async () => {
    const topic = `note:${sharedNote}:7`;
    const got: unknown[] = [];
    expect(track(owner.db, await join(owner.db, topic, (p) => got.push(p)))).toBe("SUBSCRIBED");
    const r = await join(researcher.db, topic);
    const v = await join(viewer.db, topic);
    track(researcher.db, r);
    expect(track(viewer.db, v)).toBe("SUBSCRIBED");
    await r.channel.send({ type: "broadcast", event: "ping", payload: { from: "researcher" } });
    await v.channel.send({ type: "broadcast", event: "ping", payload: { from: "viewer" } });
    await new Promise((res) => setTimeout(res, 1500));
    expect(got).toEqual([{ from: "researcher" }]);
  });

  it("starts a new shared document when content changes without one", async () => {
    const a = admin();
    const before = (await a.from("notes").select("collab_epoch").eq("id", sharedNote).single()).data!.collab_epoch;
    // A collaborative save carries the shared state: same document.
    await researcher.db.from("notes").update({ content: { ...doc, x: 1 }, ydoc: "AAA=" }).eq("id", sharedNote);
    expect((await a.from("notes").select("collab_epoch, ydoc").eq("id", sharedNote).single()).data).toEqual({ collab_epoch: before, ydoc: "AAA=" });
    // A restore writes content alone: new document, old state dropped.
    await researcher.db.from("notes").update({ content: { ...doc, x: 2 } }).eq("id", sharedNote);
    expect((await a.from("notes").select("collab_epoch, ydoc").eq("id", sharedNote).single()).data).toEqual({ collab_epoch: before + 1, ydoc: null });
    // Nobody can set the epoch directly.
    await researcher.db.from("notes").update({ collab_epoch: 99 }).eq("id", sharedNote);
    expect((await a.from("notes").select("collab_epoch").eq("id", sharedNote).single()).data!.collab_epoch).toBe(before + 1);
  });
});
