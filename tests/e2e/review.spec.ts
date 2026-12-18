import { expect, test } from "@playwright/test";
import { addMember, admin, createUser, signIn, watchErrors } from "./support";

test("a supervisor verifies a finding a researcher submitted", async ({ browser }) => {
  const owner = await createUser("owner", "Maya Rahman");
  const researcher = await createUser("res", "Rafi Researcher");
  const supervisor = await createUser("sup", "Dana Supervisor");
  const db = admin();
  const { data: ws } = await db.from("workspaces").insert({ name: "Review flow", owner_id: owner.id, created_by: owner.id }).select("id").single();
  await addMember(ws!.id, researcher.id, "researcher", owner.id);
  await addMember(ws!.id, supervisor.id, "supervisor", owner.id);
  const { data: source } = await db
    .from("resources")
    .insert({ workspace_id: ws!.id, type: "journal_article", title: "Tutoring and engagement", year: 2024, contributor_id: researcher.id, relevance: "Core evidence." })
    .select("id")
    .single();
  const base = `/w/${ws!.id}`;

  const r = await browser.newPage();
  const rErrors = watchErrors(r);
  await test.step("researcher drafts a finding with evidence and submits it", async () => {
    await signIn(r, researcher.email);
    await r.goto(`${base}/findings/new?resource=${source!.id}`);
    await r.getByLabel("Finding", { exact: true }).fill("AI tutoring raised engagement but not exam scores");
    await r.getByLabel(/Statement|Explanation/).first().fill("Two studies show higher engagement with no change in exam results.");
    await r.getByLabel(/Page/).first().fill("12");
    await r.getByRole("button", { name: "Save and request review" }).click();
    await r.waitForURL(/findings\/[0-9a-f-]{36}$/);
    await expect(r.getByText("Submitted").first()).toBeVisible();
  });
  const findingUrl = r.url();
  rErrors.assertNone();

  const s = await browser.newPage();
  await test.step("it shows up in the supervisor's queue", async () => {
    await signIn(s, supervisor.email);
    await s.goto("/supervisor");
    await expect(s.getByText("AI tutoring raised engagement but not exam scores")).toBeVisible();
  });

  await test.step("supervisor verifies it after confirming the checks", async () => {
    await s.goto(findingUrl);
    await s.getByRole("button", { name: "Verify" }).click();
    const dialog = s.getByRole("dialog");
    const confirm = dialog.getByRole("button", { name: "Verify" });
    await expect(confirm).toBeDisabled();
    for (const box of await dialog.getByRole("checkbox").all()) await box.check();
    await confirm.click();
    await expect(s.getByText(/Verified by/)).toBeVisible();
    await expect(s.getByRole("link", { name: "Edit" })).toHaveCount(0);
  });

  await test.step("the verified finding appears in the report", async () => {
    await s.goto(`${base}/reports/preview?s=findings,references`);
    await expect(s.getByRole("heading", { name: /AI tutoring raised engagement/ })).toBeVisible();
    await expect(s.getByText("Tutoring and engagement").first()).toBeVisible();
  });

  await db.from("workspaces").delete().eq("id", ws!.id);
});
