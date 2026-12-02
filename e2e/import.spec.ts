import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { shot, signUp } from "./helpers";

/**
 * The M08 acceptance path: the invented HoneyBook-style fixtures import 10
 * contacts and 5 projects with a per-row report, a broken CSV gets a clear
 * message (not a 500), and a PDF without AI is kept on the client and turned
 * into a contract template by hand.
 */

const fixture = (name: string) => join(process.cwd(), "src/db/fixtures/imports", name);

async function contractPdf() {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  ["Photography agreement", "The studio will deliver 400 edited images within six weeks."].forEach(
    (line, i) => page.drawText(line, { x: 50, y: 790 - i * 18, size: 11, font }),
  );
  return Buffer.from(await doc.save());
}

test("import contacts, projects and a PDF", async ({ page }) => {
  const id = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  await signUp(page, "Ines Calder", `import-${id}@example.com`, `e2e-pass-${id}`);

  await page.goto("/app/clients");
  await page.getByRole("link", { name: "Import" }).click();
  await expect(page.getByRole("heading", { name: "Import", level: 1 })).toBeVisible();
  await expect(
    page.getByText("Clientoro is not affiliated with HoneyBook or Dubsado."),
  ).toBeVisible();
  await shot(page, "60-import");

  // A broken file: a clear message, and the page still works.
  await page.locator("#file").setInputFiles(fixture("bad-ragged.csv"));
  await page.getByRole("button", { name: "Upload and check columns" }).click();
  await expect(page.getByText(/more values than the header has columns/)).toBeVisible();
  await shot(page, "61-import-bad-file");

  // Contacts.
  await page.locator("#file").setInputFiles(fixture("honeybook-contacts.csv"));
  await page.getByRole("button", { name: "Upload and check columns" }).click();
  await page.waitForURL(/\/app\/import\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "Check the columns" })).toBeVisible();
  await expect(page.locator("#map_email")).toHaveValue("1");
  await shot(page, "62-import-columns");
  await page.getByRole("button", { name: "Import 10 rows" }).click();
  await expect(page.getByRole("heading", { name: "Import finished" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open client" })).toHaveCount(10);
  await expect(page.getByText(/10 imported, 0 imported but need a look, 0 skipped/)).toBeVisible();
  await shot(page, "63-import-report");

  // Projects, matched to those contacts by email.
  await page.goto("/app/import");
  await page.locator("#kind").selectOption("projects");
  await page.locator("#file").setInputFiles(fixture("honeybook-projects.csv"));
  await page.getByRole("button", { name: "Upload and check columns" }).click();
  await page.waitForURL(/\/app\/import\/[0-9a-f-]{36}$/);
  await page.getByRole("button", { name: "Import 5 rows" }).click();
  await expect(page.getByRole("heading", { name: "Import finished" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open project" })).toHaveCount(5);
  await expect(page.getByText("Needs review").first()).toBeVisible();
  await page.getByRole("link", { name: "Open project" }).first().click();
  await expect(page.getByRole("heading", { name: "Okafor wedding" })).toBeVisible();
  await expect(page.getByText(/Total: \$4,800\.00, Paid: \$1,200\.00/)).toBeVisible();

  // A contract PDF kept on a client, no AI configured.
  await page.goto("/app/import");
  await page.locator("#pdf-client").selectOption({ label: "Maya Okafor" });
  await page.locator("#pdf-file").setInputFiles({
    name: "Okafor contract.pdf",
    mimeType: "application/pdf",
    buffer: await contractPdf(),
  });
  await page.getByRole("button", { name: "Upload PDF" }).click();
  await expect(page.getByText("Okafor contract.pdf")).toBeVisible();
  await expect(page.getByRole("button", { name: "Rebuild with AI" })).toHaveCount(0);

  await page.goto("/app/clients");
  await page.getByRole("link", { name: "Maya Okafor" }).click();
  const docs = page.locator("section", {
    has: page.getByRole("heading", { name: "Imported documents" }),
  });
  await expect(docs.getByText("Okafor contract.pdf")).toBeVisible();
  await shot(page, "64-client-imported-pdf");
  await docs.getByRole("button", { name: "Make a contract template from the text" }).click();
  await docs.getByRole("link", { name: /open the contract template/ }).click();
  await expect(page.getByRole("heading", { name: "Okafor contract" })).toBeVisible();
  await expect(page.getByLabel("Contract text")).toHaveValue(/deliver 400 edited images/);
  await shot(page, "65-contract-template");

  // A new contract on the client's project can start from the template.
  await page.goto("/app/clients");
  await page.getByRole("link", { name: "Maya Okafor" }).click();
  await page
    .getByRole("link", { name: /Okafor wedding/ })
    .first()
    .click();
  await page.waitForURL(/\/app\/projects\/[0-9a-f-]{36}$/);
  await page.getByLabel("Start the contract from").selectOption({ label: "Okafor contract" });
  await shot(page, "66-new-contract-from-template");
  await page.getByRole("button", { name: "New contract" }).click();
  await page.waitForURL(/\/app\/contracts\/[0-9a-f-]{36}$/);
  await expect(page.getByLabel("Contract text")).toHaveValue(/deliver 400 edited images/);
});
