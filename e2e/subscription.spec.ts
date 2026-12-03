import { expect, test } from "@playwright/test";
import { shot, signUp } from "./helpers";

// Cloud billing against e2e/fake-polar.mjs. Needs a DEPLOYMENT=cloud server with
// CLOUD_TRIAL_DAYS=0 (so a new studio starts read-only) and the POLAR_* variables
// pointing at the stand-in; see e2e/README.md. No real payment provider is called.
test.skip(!process.env.E2E_BILLING, "Set E2E_BILLING=1 against a cloud server with Polar set up");

test("a read-only studio subscribes, works, cancels, and its clients are never blocked", async ({
  page,
  browser,
}) => {
  const stamp = `${Date.now()}-${test.info().project.name}`;
  await signUp(page, "Ines Varga", `billing-${stamp}@example.com`, "billing-test-password-1");

  // Trial length 0: read-only from the start. Reading works; creating is sent to the Plan page.
  await expect(page.locator("[data-notice=read-only]")).toBeVisible();
  await page.goto("/app/forms");
  await page.getByRole("button", { name: "New inquiry form" }).click();
  await page.waitForURL(/\/app\/billing\?read-only=1/);
  await expect(page.locator("[data-access=read_only]")).toContainText("export your data");
  await shot(page, "95-plan-read-only");

  // Subscribe through the stand-in checkout. Its webhook arrives before the redirect back.
  await page.getByRole("button", { name: "Subscribe to Cloud Solo, monthly" }).click();
  await expect(page.getByRole("heading", { name: "Fake Polar checkout" })).toBeVisible();
  await page.getByRole("button", { name: "Pay (test)" }).click();
  await page.waitForURL(/\/app\/billing\?checkout=done/);
  await expect(page.locator("[data-access=subscribed]")).toContainText("Renews on");
  await expect(page.locator("[data-notice]")).toHaveCount(0);
  await shot(page, "96-plan-subscribed");

  // Writable again: make a lead form.
  await page.goto("/app/forms");
  await page.getByRole("button", { name: "New inquiry form" }).click();
  await page.waitForURL(/\/app\/forms\/[0-9a-f-]{36}$/);
  const formPath = new URL(
    await page.getByRole("textbox", { name: "Link to the form" }).inputValue(),
  ).pathname;

  // Cancel in the stand-in portal: the subscription is revoked and the studio is read-only.
  await page.goto("/app/billing");
  await page.getByRole("button", { name: "Manage subscription" }).click();
  await expect(page.getByRole("heading", { name: "Fake Polar customer portal" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel subscription now" }).click();
  await page.waitForURL(/\/app\/billing$/);
  await expect(page.locator("[data-access=read_only]")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Subscribe to Cloud Studio, yearly" }),
  ).toBeVisible();

  // A client can still send the form to the read-only studio.
  const visitorContext = await browser.newContext({ viewport: page.viewportSize() ?? undefined });
  const visitor = await visitorContext.newPage();
  await visitor.goto(formPath);
  await visitor.getByLabel("Your name").fill("Odile Marsh");
  await visitor.getByLabel("Email").fill(`odile-${stamp}@example.com`);
  await visitor.getByRole("button", { name: "Send" }).click();
  await expect(visitor.getByText("Sent.")).toBeVisible();
  await visitorContext.close();

  // And the studio can read it.
  await page.goto("/app/clients");
  await expect(page.getByText("Odile Marsh").first()).toBeVisible();
  await shot(page, "97-read-only-inquiries");
});

test("a forged webhook is refused", async ({ request }) => {
  const res = await request.post("/api/subscription/webhook", {
    headers: {
      "webhook-id": "msg_forged",
      "webhook-timestamp": String(Math.floor(Date.now() / 1000)),
      "webhook-signature": "v1,AAAA",
    },
    data: { type: "subscription.active", data: {} },
  });
  expect(res.status()).toBe(400);
});
