import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

/**
 * The acceptance path for M03 and M04: a studio sends a proposal, the client
 * accepts, the studio sends a contract, the client signs (the signed PDF's
 * SHA-256 matches the audit record), the studio connects its own Stripe
 * account and sends an invoice, and the client pays the deposit and then the
 * balance. Stripe is the local stand-in in e2e/fake-stripe.mjs; the app talks
 * to it through STRIPE_API_BASE and receives real, signed webhooks.
 * Screenshots go to test-results/screens.
 */

const shot = (page: Page, name: string) =>
  page.screenshot({
    path: `test-results/screens/${test.info().project.name}-${name}.png`,
    fullPage: true,
  });

async function confirmDialog(page: Page, button: string) {
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: button }).click();
  await expect(dialog).toBeHidden({ timeout: 20_000 });
}

/** Signs up a new studio. Retries when the auth rate limiter (a few sign-ups per 10 s) pushes back. */
async function signUp(page: Page, name: string, email: string, password: string) {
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

test("proposal to signed contract to paid deposit", async ({ page, browser, request }) => {
  const id = `${Date.now()}${Math.floor(Math.random() * 1000)}`;

  // Studio signs up.
  await page.goto("/signup");
  await shot(page, "01-signup");
  await signUp(page, "Rowan Ashdown", `studio-${id}@example.com`, `e2e-pass-${id}`);

  // New inquiry creates a client and project.
  await page.getByRole("link", { name: "New inquiry" }).first().click();
  await page.locator("#clientName:visible").fill("Harriet Vale");
  await page.locator("#email:visible").fill(`harriet-${id}@example.com`);
  await page.locator("#title:visible").fill("Vale wedding at the boathouse");
  await page.locator("#eventDate:visible").fill("2027-09-18");
  await page.getByRole("button", { name: "Add inquiry" }).click();
  await page.waitForURL(/\/app\/projects\/[0-9a-f-]{36}$/);
  const projectUrl = page.url();

  // Proposal with a custom line, then send.
  await page.getByRole("button", { name: "New proposal" }).click();
  await page.waitForURL(/\/app\/proposals\//);
  await page.locator("#description:visible").fill("Full-day coverage");
  await page.locator("#price:visible").fill("2500");
  await page.getByRole("button", { name: "Add line" }).click();
  await expect(page.getByText("Full-day coverage")).toBeVisible();
  await shot(page, "02-proposal-draft");
  await page.getByRole("button", { name: "Send to client" }).click();
  await confirmDialog(page, "Send proposal");
  const proposalLink = await page
    .getByRole("textbox", { name: "Client's private link" })
    .inputValue();
  expect(proposalLink).toMatch(/\/p\/proposal\/[A-Za-z0-9_-]{32}$/);

  // The client accepts, in a separate browser context with no studio session.
  const clientContext = await browser.newContext({ viewport: page.viewportSize() ?? undefined });
  const client = await clientContext.newPage();
  await client.goto(new URL(proposalLink).pathname);
  await expect(client.getByRole("heading", { level: 1 })).toContainText("Proposal for");
  await shot(client, "03-client-proposal");
  await client.getByRole("button", { name: "Accept proposal" }).click();
  await expect(client.getByText("You accepted this proposal.")).toBeVisible();

  // Studio sends the contract; the accepted proposal fills the merge fields.
  await page.goto(projectUrl);
  await page.getByRole("button", { name: "New contract" }).click();
  await page.waitForURL(/\/app\/contracts\//);
  await expect(page.getByText(/The total fee is .2,500.00/)).toBeVisible();
  await shot(page, "04a-contract-draft");
  await page.getByRole("button", { name: "Send for signing" }).click();
  await confirmDialog(page, "Send contract");
  const contractLink = await page
    .getByRole("textbox", { name: "Client's private signing link" })
    .inputValue();
  const contractUrl = page.url();

  // The client signs with a typed name.
  await client.goto(new URL(contractLink).pathname);
  await expect(client.getByText("Harriet Vale").first()).toBeVisible();
  await shot(client, "04-client-sign");
  await client.getByRole("button", { name: "Sign contract" }).click();
  await expect(client.getByText("Tick the box to agree to sign electronically.")).toBeVisible();
  await client.getByLabel("I agree to sign electronically").check();
  if (test.info().project.name === "mobile") {
    // On the phone, draw the signature instead of typing it.
    await client.getByRole("radio", { name: "Draw it" }).click();
    const box = (await client.getByLabel("Draw your signature here").boundingBox())!;
    await client.mouse.move(box.x + 30, box.y + box.height * 0.6);
    await client.mouse.down();
    for (let i = 1; i <= 12; i++) {
      await client.mouse.move(
        box.x + 30 + i * 18,
        box.y + box.height * (0.6 + (i % 2 ? -0.2 : 0.15)),
      );
    }
    await client.mouse.up();
    await shot(client, "04b-client-drawn");
  }
  await client.getByRole("button", { name: "Sign contract" }).click();
  await expect(client.getByText("Signed. Thank you.")).toBeVisible({ timeout: 30_000 });
  await shot(client, "05-client-signed");

  // The client's PDF download matches the hash in the studio's audit record.
  const downloadPromise = client.waitForEvent("download");
  await client.getByRole("link", { name: "Download signed PDF" }).click();
  const download = await downloadPromise;
  const bytes = await readFile((await download.path())!);
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
  const downloadedHash = createHash("sha256").update(bytes).digest("hex");

  await page.goto(contractUrl);
  await expect(page.getByText("Signed by")).toBeVisible();
  const auditHash = (
    await page
      .locator("dt", { hasText: "PDF SHA-256" })
      .locator("xpath=following-sibling::dd")
      .innerText()
  ).trim();
  expect(downloadedHash).toBe(auditHash);
  await shot(page, "06-studio-signed");

  // A second signature attempt is refused.
  await client.goto(new URL(contractLink).pathname);
  await expect(client.getByRole("button", { name: "Sign contract" })).toHaveCount(0);

  // The project moved to Booked.
  await page.goto(projectUrl);
  await expect(page.getByText("Contract signed by Harriet Vale")).toBeVisible();
  await shot(page, "07-project");

  // Without Stripe, invoices still open and the studio sees a connect prompt.
  await page.goto("/app/invoices");
  await expect(page.getByText("Connect your Stripe account")).toBeVisible();
  await shot(page, "08-invoices-empty");

  // The studio connects its own Stripe account with its own (test) key.
  await page.goto("/app/settings/payments");
  await expect(page.locator("#secretKey:visible")).toBeVisible();
  await shot(page, "09-payments-connect");
  await page.locator("#secretKey:visible").fill("pk_test_wrongkind");
  await page.getByRole("button", { name: "Connect Stripe" }).click();
  await expect(page.getByText("That's a publishable key")).toBeVisible();
  await page.locator("#secretKey:visible").fill(`sk_test_e2e_studio_${id}`);
  await page.getByRole("button", { name: "Connect Stripe" }).click();
  await expect(page.getByText("Connected in test mode")).toBeVisible();
  await shot(page, "10-payments-connected");

  // Invoice from the accepted proposal: 25% deposit now, balance before the event.
  await page.goto(projectUrl);
  await page.getByRole("button", { name: "New invoice" }).click();
  await page.waitForURL(/\/app\/invoices\/[0-9a-f-]{36}$/);
  const invoiceUrl = page.url();
  await expect(page.getByText("Full-day coverage")).toBeVisible();
  await expect(page.getByText("$625.00")).toBeVisible();
  await shot(page, "11-invoice-draft");
  await page.getByRole("button", { name: "Send invoice" }).click();
  await confirmDialog(page, "Send invoice");
  await expect(page.getByText("INV-0001").first()).toBeVisible();
  const invoiceLink = await page
    .getByRole("textbox", { name: "Client's payment link" })
    .inputValue();

  // The client pays the deposit on the (stand-in) Stripe page.
  await client.goto(new URL(invoiceLink).pathname);
  await shot(client, "12-client-invoice");
  await client.getByRole("button", { name: "Pay deposit" }).click();
  await client.waitForURL(/localhost:12111\/pay\//);
  await expect(client.locator("#amount")).toHaveText("62500 usd");
  await client.getByRole("button", { name: "Pay" }).click();
  await client.waitForURL(/\/p\/invoice\/.+\?paid=1$/);
  await expect(client.getByText("Thank you, your payment is received.")).toBeVisible();
  await expect(client.getByRole("button", { name: "Pay deposit" })).toHaveCount(0);
  await expect(client.getByText("$1,875.00").first()).toBeVisible();
  await shot(client, "13-client-deposit-paid");

  // Stripe retries the same webhook: nothing changes.
  const replay = await request.post("http://localhost:12111/_replay");
  expect((await replay.json()).body).toEqual({ received: true, result: "duplicate" });

  await page.goto(invoiceUrl);
  await expect(page.getByText("Deposit paid").first()).toBeVisible();
  await expect(page.getByText("$625.00 of $2,500.00")).toBeVisible();
  await shot(page, "14-studio-invoice-partial");

  // The client pays the balance: the invoice is paid in full.
  await client.goto(new URL(invoiceLink).pathname);
  await client.getByRole("button", { name: "Pay balance" }).click();
  await client.getByRole("button", { name: "Pay" }).click();
  await client.waitForURL(/\?paid=1$/);
  await expect(client.getByText("Paid in full.")).toBeVisible();
  await shot(client, "15-client-paid");
  await page.goto(invoiceUrl);
  await expect(page.getByText("$2,500.00 of $2,500.00")).toBeVisible();
  await clientContext.close();
});

test("studio pages render at this viewport", async ({ page }) => {
  const id = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  await page.goto("/");
  await shot(page, "10-home");
  await signUp(page, "Mira Okafor", `screens-${id}@example.com`, `e2e-pass-${id}`);
  await shot(page, "11-today-empty");
  for (const [path, name] of [
    ["/app/projects", "12-pipeline"],
    ["/app/clients", "13-clients"],
    ["/app/packages", "14-packages"],
    ["/app/inquiries/new", "15-new-inquiry"],
    ["/app/projects?view=archived", "16-archived"],
    ["/e-signatures", "17-e-signatures"],
  ] as const) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await shot(page, name);
  }
  // A client with its edit page and delete dialog.
  await page.goto("/app/clients/new");
  await page.locator("#name:visible").fill("Noor Haddad");
  await page.getByRole("button", { name: "Add client" }).click();
  await page.waitForURL(/\/app\/clients\/[0-9a-f-]{36}$/);
  const clientUrl = page.url();
  await page.goto(`${clientUrl}/edit`);
  await shot(page, "19-client-edit");
  await page.goto(clientUrl);
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page.waitForTimeout(300);
  await shot(page, "20-delete-dialog");
  await page.getByRole("button", { name: "Keep client" }).click();
  if (test.info().project.name === "mobile") {
    await page.goto("/app");
    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.waitForTimeout(600); // let the slide-in finish
    await shot(page, "18-mobile-menu");
  }
});
