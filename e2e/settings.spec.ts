import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { strFromU8, unzipSync } from "fflate";
import type { Page } from "@playwright/test";
import { shot as rawShot, signUp } from "./helpers";

// Wait for streamed sections to replace their loading placeholders first.
async function shot(page: Page, name: string) {
  await expect(page.locator(".animate-pulse")).toHaveCount(0);
  await rawShot(page, name);
}

const cloud = process.env.E2E_DEPLOYMENT === "cloud";

test.describe("self-hosted settings", () => {
  test.skip(cloud, "Runs against a self-hosted server");

  test("export downloads a zip with data.json; plan says self-hosted", async ({ page }, info) => {
    const stamp = `${Date.now()}${info.project.name}`;
    await signUp(page, "Tamsin Okafor", `export-${stamp}@example.com`, "export-test-password-1");
    if (info.project.name === "mobile") {
      await page.getByRole("button", { name: "Open menu" }).click();
      await page.getByRole("link", { name: "Settings" }).click();
    } else {
      await page.getByRole("button", { name: /^Account:/ }).click();
      await page.getByRole("menuitem", { name: "Settings" }).click();
    }
    await expect(page).toHaveURL(/\/app\/settings$/);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await shot(page, "90-settings");

    await page.getByRole("link", { name: "Plan" }).click();
    await expect(page.locator("[data-plan=self_host]")).toBeVisible();
    await shot(page, "91-plan-self-host");

    await page.goto("/app/settings/export");
    await expect(page.getByText("No exports yet.")).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Download export (.zip)" }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^clientoro-export-.+\.zip$/);
    const bytes = readFileSync((await download.path())!);
    expect(bytes.subarray(0, 2).toString()).toBe("PK");
    const entries = unzipSync(new Uint8Array(bytes));
    const data = JSON.parse(strFromU8(entries["data.json"]!));
    expect(data.format).toBe("clientoro-export/1");
    expect(data.members[0].name).toBe("Tamsin Okafor");
    await page.reload();
    await expect(page.getByText("by Tamsin Okafor")).toBeVisible();
    await shot(page, "92-export");
  });
});

test("privacy and DPA drafts", async ({ page }) => {
  for (const [path, name] of [
    ["/privacy", "privacy"],
    ["/dpa", "dpa"],
  ] as const) {
    await page.goto(path);
    await expect(page.locator("[data-draft]")).toContainText("No lawyer has reviewed");
    await shot(page, `93-${name}`);
  }
});

test.describe("cloud sign-up", () => {
  test.skip(!cloud, "Set E2E_DEPLOYMENT=cloud against a DEPLOYMENT=cloud server");
  test.skip(Boolean(process.env.E2E_BILLING), "Shows the preview, which billing replaces");

  test("says it is a preview and starts on Solo", async ({ page }, info) => {
    await page.goto("/signup");
    await expect(page.locator("[data-cloud-notice]")).toContainText("Nothing is charged");
    const stamp = `${Date.now()}${info.project.name}`;
    await signUp(page, "Noor Halvorsen", `cloud-${stamp}@example.com`, "cloud-test-password-1");
    await page.goto("/app/billing");
    await expect(page.locator("[data-plan=cloud_solo]")).toContainText("Cloud Solo");
    await shot(page, "94-plan-cloud");
  });
});
