import { expect, test } from "@playwright/test";
import { createUser, admin, signIn } from "./support";

test("the workspace works on a phone", async ({ page }) => {
  const owner = await createUser("mobile", "Maya Rahman");
  const { data: ws } = await admin().from("workspaces").insert({ name: "Phone project", owner_id: owner.id, created_by: owner.id }).select("id").single();
  await admin().from("resources").insert({ workspace_id: ws!.id, type: "website", title: "Pocket source", url: "https://example.org/pocket", contributor_id: owner.id });

  await signIn(page, owner.email);
  await page.goto(`/w/${ws!.id}/library`);
  const nav = page.getByRole("navigation", { name: "Mobile" });
  await expect(nav).toBeVisible();
  await expect(page.getByText("Pocket source").filter({ visible: true }).first()).toBeVisible();

  // Nothing should scroll sideways.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);

  await nav.getByRole("link", { name: /Tasks/ }).click();
  await page.waitForURL(/\/tasks/);
  await admin().from("workspaces").delete().eq("id", ws!.id);
});
