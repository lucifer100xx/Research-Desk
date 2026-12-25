import path from "node:path";
import { expect, test } from "@playwright/test";
import { PASSWORD, confirmationCode, uniqueEmail, watchErrors } from "./support";

const fixture = (name: string) => path.join(__dirname, "fixtures", name);

test("a new researcher signs up, sets up a workspace and collects sources", async ({ page }) => {
  const errors = watchErrors(page);
  const email = uniqueEmail("owner");

  await test.step("landing page", async () => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /Ideas grow together/ })).toBeVisible();
  });

  await test.step("sign up and confirm email", async () => {
    await page.goto("/sign-up");
    await page.getByLabel("Full name").fill("Maya Rahman");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByRole("heading", { name: /Verify your email/ })).toBeVisible();
    await page.getByLabel(/6-digit code/).fill(await confirmationCode(email));
    await page.getByRole("button", { name: /^Verify$/ }).click();
    await page.waitForURL(/onboarding/);
  });

  await test.step("onboarding", async () => {
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Institution").fill("Example University");
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByLabel("Project name").fill("AI in Higher Education");
    await page.getByRole("button", { name: /Create|Continue/ }).last().click();
    await expect(page.getByLabel("Research objectives")).toBeVisible();
    await page.getByPlaceholder(/How does AI tutoring/).first().fill("How does AI tutoring affect engagement?");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("heading", { name: "Invite your team" })).toBeVisible();
    await page.getByRole("button", { name: "Skip for now" }).click();
    await page.getByRole("button", { name: "Go to overview" }).click();
    await page.waitForURL(/\/w\/[0-9a-f-]{36}$/);
  });
  const wsUrl = page.url();

  await test.step("add a source by hand", async () => {
    await page.goto(wsUrl + "/library/new?mode=manual");
    await page.getByLabel("Title").fill("AI tutors in first-year mathematics");
    await page.getByLabel("Authors").fill("Chen, Wei; Kumar, Asha");
    await page.getByLabel("Year").fill("2024");
    await page.getByLabel("Journal or source").fill("Journal of Learning Analytics");
    await page.getByLabel("Research relevance").fill("Direct evidence on engagement effects of AI tutoring.");
    await page.getByRole("button", { name: "Add to library" }).click();
    await page.waitForURL(/library\/[0-9a-f-]{36}/);
    await expect(page.getByRole("heading", { name: "AI tutors in first-year mathematics" })).toBeVisible();
  });

  await test.step("ask for a review, and can't verify it yourself", async () => {
    await page.getByRole("button", { name: "Request review" }).click();
    await page.getByRole("button", { name: "Send request" }).click();
    await expect(page.getByText("Pending").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Verify" })).toBeDisabled();
  });

  await test.step("upload a PDF and a CSV", async () => {
    await page.goto(wsUrl + "/library/new?mode=file");
    await page.locator("input[type=file]").first().setInputFiles([fixture("sample.pdf"), fixture("sample.csv")]);
    await page.getByLabel("Title").fill("Engagement study data");
    await page.getByLabel("Research relevance").fill("Raw scores behind the engagement claim.");
    await page.getByRole("button", { name: "Add to library" }).click();
    await page.waitForURL(/library\/[0-9a-f-]{36}/, { timeout: 30_000 });
    await page.getByRole("tab", { name: /Document/ }).click();
    await expect(page.locator("canvas").first()).toBeVisible();
    await page.getByRole("button", { name: /^sample\.csv/ }).click();
    await expect(page.getByText("4 rows")).toBeVisible();
  });

  await test.step("warn about duplicate uploads", async () => {
    await page.goto(wsUrl + "/library/new?mode=file");
    await page.locator("input[type=file]").first().setInputFiles([fixture("sample.pdf")]);
    await expect(page.getByText(/same file is already in this workspace/)).toBeVisible();
  });

  await test.step("search and export", async () => {
    const ws = wsUrl.split("/w/")[1];
    const search = await page.request.get(`/api/search?w=${ws}&q=tutor`);
    expect(await search.text()).toContain("tutor");
    const bib = await page.request.get(`${wsUrl}/library/export?format=bibtex`);
    expect(await bib.text()).toContain("@");
  });

  errors.assertNone();
});
