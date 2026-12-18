import { expect, test } from "@playwright/test";

test("signed-out visitors can read the sign-in page in Bengali", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByRole("radio", { name: "বাংলা" }).click();

  await expect(page.getByRole("heading", { name: "আবার স্বাগতম" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "bn");
  await expect(page.getByLabel("ইমেইল")).toBeVisible();

  // The choice survives a reload, then switches back.
  await page.reload();
  await expect(page.getByRole("heading", { name: "আবার স্বাগতম" })).toBeVisible();
  await page.getByRole("radio", { name: "English" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});
