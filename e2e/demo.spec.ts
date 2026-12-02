import { expect, test } from "@playwright/test";
import { shot } from "./helpers";

// Needs the demo seed run against the same database before the app starts,
// with DEMO_PASSWORD set in both places (see e2e/README.md).
const password = process.env.DEMO_PASSWORD;

test("the seeded demo studio", async ({ page }) => {
  test.skip(!password, "DEMO_PASSWORD not set; the demo seed was not run");
  await page.goto("/login");
  await page.locator("#email:visible").fill("demo@example.com");
  await page.locator("#password:visible").fill(password!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/app");
  // On a phone the studio name sits in the closed menu, so check it is on the page.
  await expect(page.getByText("Northlight Studio").first()).toBeAttached();

  await page.goto("/app/projects");
  await expect(page.getByText("Hartwell and Okoye wedding").first()).toBeVisible();
  await shot(page, "75-demo-pipeline");

  await page.getByText("Hartwell and Okoye wedding").first().click();
  await page.waitForURL(/\/app\/projects\/[0-9a-f-]{36}$/);
  await expect(page.getByText(/signed/i).first()).toBeVisible();
  await expect(page.getByText("Deposit paid").first()).toBeVisible();
  await shot(page, "76-demo-project");

  await page.goto("/app/workflows");
  await shot(page, "77-demo-workflows");
});
