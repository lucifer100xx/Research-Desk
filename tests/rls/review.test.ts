import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, cleanup, makeUser, makeWorkspace, rlsEnabled, type TestUser } from "./helpers";

describe.skipIf(!rlsEnabled)("verification workflow", () => {
  let owner: TestUser, researcher: TestUser, supervisor: TestUser, leader: TestUser;
  let ws: string;

  const addSource = async (u: TestUser, title: string) => {
    const { data, error } = await u.db.from("resources").insert({ workspace_id: ws, type: "website", title, url: `https://example.org/${encodeURIComponent(title)}`, contributor_id: u.id }).select("id").single();
    if (error) throw error;
    return data.id;
  };

  beforeAll(async () => {
    [owner, researcher, supervisor, leader] = await Promise.all(["owner", "researcher", "supervisor", "leader"].map(makeUser));
    ws = await makeWorkspace(owner, [[researcher, "researcher"], [supervisor, "supervisor"], [leader, "team_leader"]]);
  });
  afterAll(() => cleanup([owner, researcher, supervisor, leader], [ws]));

  it("refuses direct status changes outside the review functions", async () => {
    const id = await addSource(researcher, "Direct status");
    const { error } = await researcher.db.from("resources").update({ review_status: "verified" }).eq("id", id);
    expect(error).not.toBeNull();
    const { data } = await admin().from("resources").select("review_status").eq("id", id).single();
    expect(data?.review_status).toBe("collected");
  });

  it("lets a supervisor verify a requested source, and only reviewers", async () => {
    const id = await addSource(researcher, "Needs review");
    expect((await researcher.db.rpc("request_review", { p_type: "resource", p_id: id })).error).toBeNull();
    const { error: notReviewer } = await researcher.db.rpc("submit_review", { p_type: "resource", p_id: id, p_action: "approved" });
    expect(notReviewer).not.toBeNull();
    const { data, error } = await supervisor.db.rpc("submit_review", { p_type: "resource", p_id: id, p_action: "approved", p_comment: "Checked." });
    expect(error).toBeNull();
    expect(data).toBe("verified");
  });

  it("stops people verifying their own work unless the owner allows it", async () => {
    const id = await addSource(leader, "Leader's own");
    await leader.db.rpc("request_review", { p_type: "resource", p_id: id });
    const { error } = await leader.db.rpc("submit_review", { p_type: "resource", p_id: id, p_action: "approved" });
    expect(error?.message).toMatch(/own work/);
  });

  it("requires a reason for change requests and rejections", async () => {
    const id = await addSource(researcher, "Needs a reason");
    await researcher.db.rpc("request_review", { p_type: "resource", p_id: id });
    const { error } = await supervisor.db.rpc("submit_review", { p_type: "resource", p_id: id, p_action: "rejected" });
    expect(error).not.toBeNull();
  });

  it("won't verify a finding that has no evidence", async () => {
    const { data: f } = await researcher.db.from("findings").insert({ workspace_id: ws, title: "Unsupported claim", body: "No source yet.", contributor_id: researcher.id }).select("id").single();
    const { error: request } = await researcher.db.rpc("request_review", { p_type: "finding", p_id: f!.id });
    expect(request?.message).toMatch(/at least one source/);
    const { error: verify } = await supervisor.db.rpc("submit_review", { p_type: "finding", p_id: f!.id, p_action: "approved" });
    expect(verify).not.toBeNull();
  });

  it("records every decision in the review history", async () => {
    const id = await addSource(researcher, "Audited");
    await researcher.db.rpc("request_review", { p_type: "resource", p_id: id });
    await supervisor.db.rpc("submit_review", { p_type: "resource", p_id: id, p_action: "changes_requested", p_comment: "Add the access date." });
    const { data } = await researcher.db.from("reviews").select("action, actor_id, comment").eq("target_id", id).order("created_at");
    expect(data?.map((r) => r.action)).toEqual(["requested", "changes_requested"]);
    expect(data?.[1]).toMatchObject({ actor_id: supervisor.id, comment: "Add the access date." });
  });
});

describe.skipIf(!rlsEnabled)("private work stays private", () => {
  let author: TestUser, teammate: TestUser, outsider: TestUser;
  let ws: string, otherWs: string, privateNote: string;

  beforeAll(async () => {
    [author, teammate, outsider] = await Promise.all(["author", "teammate", "outsider"].map(makeUser));
    ws = await makeWorkspace(author, [[teammate, "researcher"]]);
    otherWs = await makeWorkspace(outsider);
    const { data, error } = await author.db.from("notes").insert({ workspace_id: ws, title: "Zanzibar draft thoughts", content_text: "quixotic hypothesis", visibility: "private" }).select("id").single();
    if (error) throw error;
    privateNote = data.id;
    await author.db.from("notes").insert({ workspace_id: ws, title: "Shared zanzibar summary", visibility: "shared" });
  });
  afterAll(() => cleanup([author, teammate, outsider], [ws, otherWs]));

  it("hides private notes from teammates", async () => {
    const { data } = await teammate.db.from("notes").select("id, title").eq("workspace_id", ws);
    expect(data?.map((n) => n.title)).toEqual(["Shared zanzibar summary"]);
    const { data: versions } = await teammate.db.from("note_versions").select("id").eq("note_id", privateNote);
    expect(versions).toEqual([]);
  });

  it("does not let teammates edit or publish someone else's private note", async () => {
    await teammate.db.from("notes").update({ visibility: "shared", title: "Hijacked" }).eq("id", privateNote);
    const { data } = await admin().from("notes").select("title, visibility").eq("id", privateNote).single();
    expect(data).toEqual({ title: "Zanzibar draft thoughts", visibility: "private" });
  });

  it("keeps private notes out of search", async () => {
    const { data: mine } = await author.db.rpc("search_workspace", { p_workspace: ws, p_query: "zanzibar" });
    const { data: theirs } = await teammate.db.rpc("search_workspace", { p_workspace: ws, p_query: "zanzibar" });
    expect(mine?.map((h) => h.title).sort()).toEqual(["Shared zanzibar summary", "Zanzibar draft thoughts"]);
    expect(theirs?.map((h) => h.title)).toEqual(["Shared zanzibar summary"]);
    const { data: outside } = await outsider.db.rpc("search_workspace", { p_workspace: ws, p_query: "zanzibar" });
    expect(outside ?? []).toEqual([]);
  });

  it("keeps notifications to their owner", async () => {
    await admin().from("notifications").insert({ user_id: author.id, workspace_id: ws, type: "task", title: "Only for the author" });
    const { data } = await teammate.db.from("notifications").select("id").eq("user_id", author.id);
    expect(data).toEqual([]);
  });

  it("keeps uploaded files inside their workspace", async () => {
    const path = `${ws}/${crypto.randomUUID()}/notes.txt`;
    const { error: up } = await author.db.storage.from("resource-files").upload(path, new Blob(["field notes"], { type: "text/plain" }));
    expect(up).toBeNull();
    const { data: ok } = await teammate.db.storage.from("resource-files").download(path);
    expect(await ok?.text()).toBe("field notes");
    const { data: blocked } = await outsider.db.storage.from("resource-files").download(path);
    expect(blocked).toBeNull();
    const { error: wrongPlace } = await outsider.db.storage.from("resource-files").upload(`${ws}/${crypto.randomUUID()}/x.txt`, new Blob(["x"]));
    expect(wrongPlace).not.toBeNull();
    await admin().storage.from("resource-files").remove([path]);
  });
});
