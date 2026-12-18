import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, cleanup, makeUser, makeWorkspace, rlsEnabled, type TestUser } from "./helpers";

describe.skipIf(!rlsEnabled)("workspace isolation and roles", () => {
  let owner: TestUser, researcher: TestUser, viewer: TestUser, supervisor: TestUser, outsider: TestUser;
  let ws: string, otherWs: string, resourceId: string;

  beforeAll(async () => {
    [owner, researcher, viewer, supervisor, outsider] = await Promise.all(["owner", "researcher", "viewer", "supervisor", "outsider"].map(makeUser));
    ws = await makeWorkspace(owner, [[researcher, "researcher"], [viewer, "viewer"], [supervisor, "supervisor"]]);
    otherWs = await makeWorkspace(outsider);
    const { data, error } = await researcher.db.from("resources").insert({ workspace_id: ws, type: "website", title: "Shared source", url: "https://example.org/a", contributor_id: researcher.id }).select("id").single();
    if (error) throw error;
    resourceId = data.id;
  });
  afterAll(() => cleanup([owner, researcher, viewer, supervisor, outsider], [ws, otherWs]));

  it("hides a workspace and its content from non-members", async () => {
    const { data: w } = await outsider.db.from("workspaces").select("id").eq("id", ws);
    const { data: r } = await outsider.db.from("resources").select("id").eq("workspace_id", ws);
    const { data: m } = await outsider.db.from("workspace_members").select("user_id").eq("workspace_id", ws);
    expect(w).toEqual([]);
    expect(r).toEqual([]);
    expect(m).toEqual([]);
  });

  it("keeps a supervisor out of workspaces they weren't added to", async () => {
    const { data } = await supervisor.db.from("workspaces").select("id").eq("id", otherWs);
    expect(data).toEqual([]);
    const { data: hits } = await supervisor.db.rpc("search_workspace", { p_workspace: otherWs, p_query: "workspace" });
    expect(hits ?? []).toEqual([]);
  });

  it("does not let non-members write into a workspace", async () => {
    const { error } = await outsider.db.from("resources").insert({ workspace_id: ws, type: "website", title: "Intruder", url: "https://example.org/x" });
    expect(error).not.toBeNull();
  });

  it("lets viewers read but not write", async () => {
    const { data } = await viewer.db.from("resources").select("id").eq("id", resourceId);
    expect(data).toHaveLength(1);
    const { error } = await viewer.db.from("resources").insert({ workspace_id: ws, type: "website", title: "Viewer add", url: "https://example.org/v" });
    expect(error).not.toBeNull();
  });

  it("lets supervisors review but not add research", async () => {
    const { error } = await supervisor.db.from("resources").insert({ workspace_id: ws, type: "website", title: "Supervisor add", url: "https://example.org/s" });
    expect(error).not.toBeNull();
  });

  it("blocks role escalation", async () => {
    // There is no update policy on memberships, so a direct update changes nothing.
    await researcher.db.from("workspace_members").update({ role: "owner" }).eq("workspace_id", ws).eq("user_id", researcher.id);
    const { data: still } = await researcher.db.from("workspace_members").select("role").eq("workspace_id", ws).eq("user_id", researcher.id).single();
    expect(still?.role).toBe("researcher");

    const { error: rpc } = await researcher.db.rpc("set_member_role", { p_workspace: ws, p_user: researcher.id, p_role: "team_leader" });
    expect(rpc).not.toBeNull();
    const { error: transfer } = await researcher.db.rpc("transfer_ownership", { p_workspace: ws, p_new_owner: researcher.id });
    expect(transfer).not.toBeNull();
  });

  it("only lets the owner change ownership, archiving and the self-review policy", async () => {
    const { error: owner_id } = await owner.db.from("workspaces").update({ owner_id: researcher.id }).eq("id", ws);
    expect(owner_id?.message).toMatch(/transfer_ownership/);
    const leader = await makeUser("leader");
    const ws2 = await makeWorkspace(owner, [[leader, "team_leader"]]);
    const { error: archive } = await leader.db.from("workspaces").update({ archived_at: new Date().toISOString() }).eq("id", ws2);
    const { error: selfReview } = await leader.db.from("workspaces").update({ allow_self_review: true }).eq("id", ws2);
    expect(archive).not.toBeNull();
    expect(selfReview).not.toBeNull();
    await cleanup([leader], [ws2]);
  });

  it("keeps invitation tokens away from non-managers", async () => {
    const invite = { workspace_id: ws, email: "someone@example.test", role: "researcher" as const, invited_by: owner.id, expires_at: new Date(Date.now() + 86400000).toISOString() };
    // Invitations are only created server-side; nobody can insert one directly.
    const { error: direct } = await researcher.db.from("invitations").insert({ ...invite, token_hash: "r".repeat(64) });
    expect(direct).not.toBeNull();
    const { error } = await admin().from("invitations").insert({ ...invite, token_hash: `${ws}-token` });
    expect(error).toBeNull();
    const { data: asResearcher } = await researcher.db.from("invitations").select("id").eq("workspace_id", ws);
    const { data: asOwner } = await owner.db.from("invitations").select("id").eq("workspace_id", ws);
    expect(asResearcher).toEqual([]);
    expect(asOwner?.length ?? 0).toBeGreaterThan(0);
  });

  it("makes an archived workspace read-only", async () => {
    const ws3 = await makeWorkspace(owner, [[researcher, "researcher"]]);
    await owner.db.from("workspaces").update({ archived_at: new Date().toISOString() }).eq("id", ws3);
    const { error } = await researcher.db.from("resources").insert({ workspace_id: ws3, type: "website", title: "Late add", url: "https://example.org/late" });
    expect(error).not.toBeNull();
    await cleanup([], [ws3]);
  });
});
