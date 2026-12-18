import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, cleanup, makeUser, makeWorkspace, rlsEnabled, type TestUser } from "./helpers";

describe.skipIf(!rlsEnabled)("PDF annotations", () => {
  let owner: TestUser, researcher: TestUser, supervisor: TestUser, viewer: TestUser, outsider: TestUser;
  let ws: string, otherWs: string, fileId: string, otherFileId: string, resourceId: string;
  let sharedId: string, privateId: string;

  const rects = [{ x: 0.1, y: 0.1, w: 0.3, h: 0.02 }];
  const add = (u: TestUser, file: string, visibility: "shared" | "private", workspace = ws, resource = resourceId) =>
    u.db
      .from("pdf_annotations")
      .insert({ workspace_id: workspace, resource_id: resource, file_id: file, page: 1, quote: "q", rects, visibility, author_id: u.id })
      .select("id")
      .single();

  async function fileFor(owner: TestUser, workspace: string) {
    const { data: r, error } = await owner.db
      .from("resources")
      .insert({ workspace_id: workspace, type: "paper", title: "A PDF", contributor_id: owner.id })
      .select("id")
      .single();
    if (error) throw error;
    const { data: f, error: e } = await admin()
      .from("resource_files")
      .insert({ workspace_id: workspace, resource_id: r.id, storage_path: `${workspace}/${r.id}/${Date.now()}-${Math.random()}.pdf`, file_name: "a.pdf", mime_type: "application/pdf", uploaded_by: owner.id })
      .select("id")
      .single();
    if (e) throw e;
    return { resourceId: r.id, fileId: f.id };
  }

  beforeAll(async () => {
    [owner, researcher, supervisor, viewer, outsider] = await Promise.all(["owner", "researcher", "supervisor", "viewer", "outsider"].map(makeUser));
    ws = await makeWorkspace(owner, [[researcher, "researcher"], [supervisor, "supervisor"], [viewer, "viewer"]]);
    otherWs = await makeWorkspace(outsider);
    ({ resourceId, fileId } = await fileFor(owner, ws));
    ({ fileId: otherFileId } = await fileFor(outsider, otherWs));
    const s = await add(researcher, fileId, "shared");
    const p = await add(researcher, fileId, "private");
    if (s.error || p.error) throw s.error ?? p.error;
    sharedId = s.data.id;
    privateId = p.data.id;
  });
  afterAll(() => cleanup([owner, researcher, supervisor, viewer, outsider], [ws, otherWs]));

  it("shows shared annotations to members and private ones only to the author", async () => {
    const ids = async (u: TestUser) => ((await u.db.from("pdf_annotations").select("id").eq("file_id", fileId)).data ?? []).map((r) => r.id).sort();
    expect(await ids(researcher)).toEqual([sharedId, privateId].sort());
    expect(await ids(supervisor)).toEqual([sharedId]);
    expect(await ids(owner)).toEqual([sharedId]);
    expect(await ids(viewer)).toEqual([sharedId]);
    expect(await ids(outsider)).toEqual([]);
  });

  it("lets supervisors annotate but not viewers or outsiders", async () => {
    expect((await add(supervisor, fileId, "shared")).error).toBeNull();
    expect((await add(viewer, fileId, "shared")).error).not.toBeNull();
    expect((await add(outsider, fileId, "shared")).error).not.toBeNull();
  });

  it("ties the annotation to the file's own workspace", async () => {
    // Claiming this workspace for another workspace's file is corrected by the trigger, then refused by RLS.
    const { error } = await add(researcher, otherFileId, "shared");
    expect(error).not.toBeNull();
  });

  it("only lets authors edit their annotations", async () => {
    const { data } = await supervisor.db.from("pdf_annotations").update({ note: "hijack" }).eq("id", sharedId).select("id");
    expect(data ?? []).toEqual([]);
    const { data: mine } = await researcher.db.from("pdf_annotations").update({ note: "mine", author_id: supervisor.id }).eq("id", sharedId).select("note, author_id").single();
    expect(mine).toEqual({ note: "mine", author_id: researcher.id });
  });

  it("lets managers remove shared annotations but never private ones", async () => {
    const { data: priv } = await owner.db.from("pdf_annotations").delete().eq("id", privateId).select("id");
    expect(priv ?? []).toEqual([]);
    const { data: shared } = await owner.db.from("pdf_annotations").delete().eq("id", sharedId).select("id");
    expect(shared).toHaveLength(1);
    const { data: still } = await admin().from("pdf_annotations").select("id").eq("id", privateId);
    expect(still).toHaveLength(1);
  });
});
