import { expect, test } from "@playwright/test";
import { confirmDialog, shot, signUp } from "./helpers";

/**
 * The M06 acceptance paths: a magic link opens only that client's projects,
 * shows sent documents (never drafts), files and messages both ways, a
 * near-10 MB upload goes through, and a revoked link stops working.
 */

test("client portal: documents, files, messages and revoking", async ({ page, browser }) => {
  const id = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  await signUp(page, "Mira Solberg", `portal-${id}@example.com`, `e2e-pass-${id}`);

  const inquiry = async (name: string, email: string, title: string) => {
    await page.getByRole("link", { name: "New inquiry" }).first().click();
    await page.locator("#clientName:visible").fill(name);
    await page.locator("#email:visible").fill(email);
    await page.locator("#title:visible").fill(title);
    await page.getByRole("button", { name: "Add inquiry" }).click();
    await page.waitForURL(/\/app\/projects\/[0-9a-f-]{36}$/);
    return page.url();
  };
  const otherProjectUrl = await inquiry(
    "Theo Lindqvist",
    `theo-${id}@example.com`,
    "Lindqvist portraits",
  );
  const otherProjectId = otherProjectUrl.split("/").pop()!;
  const projectUrl = await inquiry(
    "Ines Okafor",
    `ines-${id}@example.com`,
    "Okafor wedding in the hills",
  );

  // A sent proposal shows in the portal; a draft contract doesn't.
  await page.getByRole("button", { name: "New proposal" }).click();
  await page.waitForURL(/\/app\/proposals\//);
  await page.locator("#description:visible").fill("Ceremony and portraits");
  await page.locator("#price:visible").fill("1800");
  await page.getByRole("button", { name: "Add line" }).click();
  await expect(page.getByText("Ceremony and portraits")).toBeVisible();
  await page.getByRole("button", { name: "Send to client" }).click();
  await confirmDialog(page, "Send proposal");
  await page.goto(projectUrl);
  await page.getByRole("button", { name: "New contract" }).click();
  await page.waitForURL(/\/app\/contracts\//);

  // The studio shares a file of almost 10 MB with a Hebrew name, and writes.
  await page.goto(projectUrl);
  const files = page.locator("section", { has: page.getByRole("heading", { name: "Files" }) });
  await files.getByLabel("Share a file").setInputFiles({
    name: "לוח זמנים.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.alloc(Math.floor(9.5 * 1024 * 1024), 1),
  });
  await files.getByRole("button", { name: "Upload" }).click();
  await expect(files.getByRole("link", { name: "לוח זמנים.pdf" })).toBeVisible({ timeout: 30_000 });
  const thread = page.locator("section", { has: page.getByRole("heading", { name: "Messages" }) });
  await thread
    .getByLabel("Message", { exact: true })
    .fill("Here's the day plan. Anything to change?");
  await thread.getByRole("button", { name: "Send message" }).click();
  await expect(thread.getByText("Here's the day plan. Anything to change?")).toBeVisible();

  // A portal link from the client page, shown once.
  await page.getByRole("link", { name: "Ines Okafor" }).first().click();
  await page.waitForURL(/\/app\/clients\//);
  const clientUrl = page.url();
  await page.getByRole("button", { name: "Email a portal link" }).click();
  const portalLink = await page
    .getByRole("textbox", { name: "Portal link, shown once" })
    .inputValue();
  expect(portalLink).toMatch(/\/p\/[A-Za-z0-9_-]{32}$/);
  await shot(page, "40-client-portal-panel");
  const portalPath = new URL(portalLink).pathname;

  // The client opens it in a browser with no studio session.
  const clientContext = await browser.newContext({ viewport: page.viewportSize() ?? undefined });
  const client = await clientContext.newPage();
  await client.goto(portalPath);
  await expect(client.getByRole("heading", { name: "Your projects" })).toBeVisible();
  await expect(client.getByText("Okafor wedding in the hills")).toBeVisible();
  await expect(client.getByText("Lindqvist portraits")).toHaveCount(0);
  await expect(client.getByText("one thing waiting for you")).toBeVisible();
  await shot(client, "41-portal-home");

  await client.getByRole("link", { name: /Okafor wedding in the hills/ }).click();
  await client.waitForURL(/\/projects\/[0-9a-f-]{36}$/);
  const portalProjectPath = new URL(client.url()).pathname;
  const docs = client.locator("section", {
    has: client.getByRole("heading", { name: "Documents" }),
  });
  await expect(docs.getByText("Waiting for you")).toBeVisible();
  await expect(docs.getByText("Contract")).toHaveCount(0);
  await expect(client.getByText("Here's the day plan. Anything to change?")).toBeVisible();

  // Download: an attachment with the Hebrew name intact.
  const href = await client.getByRole("link", { name: "לוח זמנים.pdf" }).getAttribute("href");
  const download = await client.request.get(href!);
  expect(download.status()).toBe(200);
  expect(download.headers()["content-disposition"]).toContain(
    `filename*=UTF-8''${encodeURIComponent("לוח זמנים.pdf")}`,
  );
  expect(download.headers()["cache-control"]).toContain("no-store");
  expect((await download.body()).byteLength).toBe(Math.floor(9.5 * 1024 * 1024));

  // The client replies and shares a file.
  const clientThread = client.locator("section", {
    has: client.getByRole("heading", { name: "Messages" }),
  });
  await clientThread
    .getByLabel("Message", { exact: true })
    .fill("Looks great. Could we start at 3 instead?");
  await clientThread.getByRole("button", { name: "Send message" }).click();
  await expect(clientThread.getByText("Looks great. Could we start at 3 instead?")).toBeVisible();
  const clientFiles = client.locator("section", {
    has: client.getByRole("heading", { name: "Files" }),
  });
  await clientFiles.getByLabel("Share a file").setInputFiles({
    name: "guest-list.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("name\nAda\nBo\n"),
  });
  await clientFiles.getByRole("button", { name: "Upload" }).click();
  await expect(clientFiles.getByRole("link", { name: "guest-list.csv" })).toBeVisible();
  await clientFiles.getByLabel("Share a file").setInputFiles({
    name: "page.html",
    mimeType: "text/html",
    buffer: Buffer.from("<p>hi</p>"),
  });
  await clientFiles.getByRole("button", { name: "Upload" }).click();
  await expect(clientFiles.getByText("That type of file can't be shared.")).toBeVisible();
  await shot(client, "42-portal-project");

  // Another client's project, and a file through it, are out of reach.
  const token = portalPath.split("/")[2];
  await client.goto(`/p/${token}/projects/${otherProjectId}`);
  await expect(client.getByRole("heading", { name: "This project isn't here" })).toBeVisible();
  const fileId = href!.split("/").pop();
  expect(
    (await client.request.get(`/p/${token}/projects/${otherProjectId}/files/${fileId}`)).status(),
  ).toBe(404);

  // The studio sees the reply and the file.
  await page.goto(projectUrl);
  await expect(page.getByText("Looks great. Could we start at 3 instead?")).toBeVisible();
  await expect(page.getByRole("link", { name: "guest-list.csv" })).toBeVisible();
  await shot(page, "43-studio-thread");
  await page.getByRole("button", { name: "Remove guest-list.csv" }).click();
  await confirmDialog(page, "Remove file");
  await expect(page.getByRole("link", { name: "guest-list.csv" })).toHaveCount(0);

  // Revoking stops the link everywhere.
  await page.goto(clientUrl);
  await page.getByRole("button", { name: "Turn off links" }).click();
  await confirmDialog(page, "Turn off links");
  await client.goto(portalProjectPath);
  await expect(client.getByRole("heading", { name: "This link was turned off" })).toBeVisible();
  expect((await client.request.get(href!)).status()).toBe(404);
  await shot(client, "44-portal-revoked");
  await clientContext.close();
});
