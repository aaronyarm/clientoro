import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { shot } from "./helpers";

const CORNERSTONE = [
  ["/open-source", "open-source"],
  ["/self-hosted", "self-hosted"],
  ["/honeybook-alternative", "honeybook-alternative"],
  ["/dubsado-alternative", "dubsado-alternative"],
  ["/honeybook-vs-dubsado", "honeybook-vs-dubsado"],
  ["/honeybook-pricing", "honeybook-pricing"],
  ["/honeybook-price-increase", "honeybook-price-increase"],
  ["/dubsado-pricing", "dubsado-pricing"],
  ["/pricing", "pricing"],
  ["/for/photographers", "for-photographers"],
  ["/client-portal", "client-portal"],
  ["/migrate/honeybook", "migrate-honeybook"],
  ["/migrate/dubsado", "migrate-dubsado"],
  ["/templates/photography-contract", "photography-contract"],
] as const;

test("home page", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "From first inquiry to paid deposit.",
  );
  await expect(page.locator("[data-price-table]")).toBeVisible();
  await expect(page.locator("[data-not-affiliated]")).toContainText("not affiliated");
  await shot(page, "70-home");
});

for (const [path, name] of CORNERSTONE) {
  test(`cornerstone page ${path}`, async ({ page }) => {
    await page.goto(path);
    // A two-sentence answer up top.
    const lead = (await page.locator("[data-lead]").innerText()).trim();
    expect(lead.match(/[.!?](\s|$)/g)?.length, lead).toBe(2);
    // A dated price table.
    await expect(page.locator("[data-price-table]").first()).toBeVisible();
    await expect(page.locator("time[datetime='2026-12-02']").first()).toBeAttached();
    // Structured data that parses, with FAQ markup matching the visible questions.
    const blocks = await page.locator("script[type='application/ld+json']").allTextContents();
    const data = blocks.map((b) => JSON.parse(b) as { "@type": string; mainEntity?: unknown[] });
    const types = data.map((d) => d["@type"]);
    expect(types).toContain("Organization");
    expect(types).toContain("SoftwareApplication");
    const faq = data.find((d) => d["@type"] === "FAQPage");
    expect(faq?.mainEntity?.length).toBe(await page.locator("[data-faq] dt").count());
    if (path.startsWith("/migrate/")) {
      const howTo = data.find((d) => d["@type"] === "HowTo") as { step?: unknown[] } | undefined;
      expect(howTo?.step?.length).toBe(await page.locator("[data-steps] > li").count());
    }
    if (path.startsWith("/templates/")) {
      await expect(page.locator("[data-disclaimer]")).toContainText("not legal advice");
    }
    await expect(page.locator("[data-not-affiliated]")).toContainText("not affiliated");
    // No sideways scrolling of the page itself at phone width (tables scroll in their own box).
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
    await shot(page, `71-${name}`);
  });
}

test("AI pages and robots", async ({ page, request }) => {
  const llms = await request.get("/llms.txt");
  expect(llms.ok()).toBe(true);
  expect(await llms.text()).toBe(readFileSync("llms.txt", "utf8").replace(/\r\n/g, "\n"));

  const robots = await (await request.get("/robots.txt")).text();
  for (const bot of ["GPTBot", "OAI-SearchBot", "ClaudeBot", "PerplexityBot", "Google-Extended"]) {
    expect(robots).toContain(`User-Agent: ${bot}`);
  }
  expect(robots).toContain("Disallow: /p/");
  expect(robots).toContain("Disallow: /app/");

  await page.goto("/ai-information");
  await expect(page.getByText("not HIPAA compliant")).toBeVisible();
  await shot(page, "72-ai-information");
});
