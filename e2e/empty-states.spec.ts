import { expect, test } from "@playwright/test";
import { shot, signUp } from "./helpers";

const PAGES = [
  ["/app", "today"],
  ["/app/projects", "pipeline"],
  ["/app/clients", "clients"],
  ["/app/scheduling", "bookings"],
  ["/app/invoices", "invoices"],
  ["/app/forms", "forms"],
  ["/app/workflows", "workflows"],
  ["/app/packages", "packages"],
  ["/app/import", "import"],
] as const;

// A brand-new studio: every rail page should say what it is for and offer one way to start.
test("empty states in a new studio", async ({ page }, info) => {
  const stamp = `${Date.now()}${info.project.name}`;
  await signUp(page, "Wren Calloway", `empty-${stamp}@example.com`, "empty-state-password-1");
  for (const [path, name] of PAGES) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    // Wait for streamed sections to replace their loading placeholders.
    await expect(page.locator(".animate-pulse")).toHaveCount(0);
    await shot(page, `80-empty-${name}`);
  }
});

test("photography contract: downloads and Use in Clientoro", async ({ page, request }, info) => {
  const pdf = await request.get("/downloads/photography-contract.pdf");
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
  const docx = await request.get("/downloads/photography-contract.docx");
  expect(docx.ok()).toBe(true);
  expect((await docx.body()).subarray(0, 2).toString()).toBe("PK");

  const stamp = `${Date.now()}${info.project.name}`;
  await signUp(page, "Ines Marlow", `starter-${stamp}@example.com`, "starter-template-pass-1");
  await page.goto("/app/import");
  await page.getByRole("button", { name: "Add the photography contract" }).click();
  await page.waitForURL(/\/app\/templates\/[0-9a-f-]{36}$/);
  await expect(page.getByLabel("Contract text")).toHaveValue(/\{\{client\.name\}\}/);
  await shot(page, "81-photography-starter");
});
