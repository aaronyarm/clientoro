import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { shot, signUp } from "./helpers";

/**
 * The M07 acceptance path: with the default "inquiry → proposal" workflow on,
 * a lead form reply gets a proposal, the run shows in the studio, and running
 * the worker again changes nothing. The worker runs once per call
 * (`dist/worker.mjs --once`), against the same DATABASE_URL as the app.
 */

/**
 * Retries because the local PGlite stand-in for Postgres resets the worker's
 * connection (read ECONNRESET) while the app is connected, whatever its
 * connection limit. Not tried against real Postgres here.
 */
function runWorker() {
  let last: unknown;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return execFileSync(process.execPath, ["dist/worker.mjs", "--once"], {
        env: process.env,
        encoding: "utf8",
        timeout: 60_000,
      });
    } catch (error) {
      last = error;
      execFileSync(process.execPath, ["-e", "setTimeout(() => {}, 1000)"]);
    }
  }
  throw last;
}

test("default workflow: inquiry to proposal, visible and idempotent", async ({ page, browser }) => {
  test.skip(!process.env.DATABASE_URL, "Needs DATABASE_URL to run the worker");
  const id = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  await signUp(page, "Sol Ferreira", `flows-${id}@example.com`, `e2e-pass-${id}`);

  await page.goto("/app/packages");
  await page.locator("#name:visible").fill("Elopement");
  await page.locator("#price:visible").fill("1500");
  await page.getByRole("button", { name: "Add package" }).click();
  await expect(page.getByRole("link", { name: /Elopement/ })).toBeVisible();

  // The defaults are there; the proposal one needs a package before it can go on.
  await page.goto("/app/workflows");
  await expect(page.getByRole("heading", { name: "Workflows", level: 1 })).toBeVisible();
  await expect(page.getByText("Remind about unpaid invoices")).toBeVisible();
  await page
    .getByRole("button", { name: "Turn on Reply to new inquiries with a proposal" })
    .click();
  await expect(page.getByText("Choose the package for the proposal step first.")).toBeVisible();
  await shot(page, "50-workflows");

  await page.getByRole("link", { name: "Reply to new inquiries with a proposal" }).click();
  await page.waitForURL(/\/app\/workflows\/[0-9a-f-]{36}$/);
  await page.getByText("Edit", { exact: true }).first().click();
  await page.locator("#step-0-packageId").selectOption({ label: "Elopement" });
  await page.getByRole("button", { name: "Save step" }).click();
  await expect(page.getByText("Send a proposal with Elopement")).toBeVisible();
  await page.getByRole("button", { name: /^Turn on / }).click();
  await expect(page.getByRole("button", { name: /^Turn off / })).toBeVisible();
  await shot(page, "51-workflow-editor");

  // A lead form, answered by a visitor.
  await page.goto("/app/forms");
  await page.getByRole("button", { name: "New inquiry form" }).click();
  await page.waitForURL(/\/app\/forms\/[0-9a-f-]{36}$/);
  const formLink = await page.getByRole("textbox", { name: "Link to the form" }).inputValue();
  const visitorContext = await browser.newContext({ viewport: page.viewportSize() ?? undefined });
  const visitor = await visitorContext.newPage();
  await visitor.goto(new URL(formLink).pathname);
  await visitor.getByLabel("Your name").fill("Rafa Mendes");
  await visitor.getByLabel("Email").fill(`rafa-${id}@example.com`);
  await visitor.getByRole("button", { name: "Send" }).click();
  await expect(visitor.getByText("Sent.")).toBeVisible();
  await visitorContext.close();

  runWorker();

  await page.goto("/app/projects");
  await page
    .getByRole("link", { name: /Inquiry from Rafa Mendes/ })
    .first()
    .click();
  await page.waitForURL(/\/app\/projects\/[0-9a-f-]{36}$/);
  const automations = page.locator("section", {
    has: page.getByRole("heading", { name: "Automations" }),
  });
  await expect(
    automations.getByText(/^Sent “Proposal for Inquiry from Rafa Mendes”/),
  ).toBeVisible();
  await expect(automations.getByText(/^Emailed the proposal to rafa-/)).toBeVisible();
  await expect(automations.getByText("Done")).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Proposal for Inquiry from Rafa Mendes/ }),
  ).toHaveCount(1);
  await shot(page, "52-project-automations");

  // Running the worker again sends nothing new.
  runWorker();
  await page.reload();
  await expect(
    page.getByRole("link", { name: /Proposal for Inquiry from Rafa Mendes/ }),
  ).toHaveCount(1);
  await page.goto("/app/workflows");
  await expect(page.getByRole("heading", { name: "Recent runs" })).toBeVisible();
  await expect(page.getByText(/^Sent “Proposal for Inquiry from Rafa Mendes”/)).toHaveCount(1);
  await shot(page, "53-workflow-runs");
});
