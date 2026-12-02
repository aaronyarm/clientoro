import { expect, test, type Page } from "@playwright/test";

export const shot = (page: Page, name: string) =>
  page.screenshot({
    path: `test-results/screens/${test.info().project.name}-${name}.png`,
    fullPage: true,
  });

export async function confirmDialog(page: Page, button: string) {
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: button }).click();
  await expect(dialog).toBeHidden({ timeout: 20_000 });
}

/** Signs up a new studio. Retries when the auth rate limiter (a few sign-ups per 10 s) pushes back. */
export async function signUp(page: Page, name: string, email: string, password: string) {
  for (let attempt = 0; attempt < 4; attempt++) {
    await page.goto("/signup");
    await page.locator("#name:visible").fill(name);
    await page.locator("#email:visible").fill(email);
    await page.locator("#password:visible").fill(password);
    await page.getByRole("button", { name: "Create account" }).click();
    const outcome = await Promise.race([
      page.waitForURL("**/app", { timeout: 20_000 }).then(() => "ok" as const),
      page
        .getByText("Too many requests")
        .waitFor({ timeout: 20_000 })
        .then(() => "limited" as const),
    ]);
    if (outcome === "ok") return;
    await page.waitForTimeout(11_000);
  }
  throw new Error("Sign-up kept hitting the rate limit");
}
