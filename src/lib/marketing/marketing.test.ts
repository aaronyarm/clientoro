import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CHECKED_ON, COMPARED, entryPrice, VENDORS } from "./facts";
import { llmsTxt } from "./llms";

const REPO_COPY = path.join(process.cwd(), "llms.txt");

describe("llms.txt", () => {
  it("the repo copy matches what the site serves", () => {
    // Regenerate with: UPDATE_LLMS=1 pnpm exec vitest run src/lib/marketing
    if (process.env.UPDATE_LLMS === "1") writeFileSync(REPO_COPY, llmsTxt());
    expect(existsSync(REPO_COPY)).toBe(true);
    expect(readFileSync(REPO_COPY, "utf8").replace(/\r\n/g, "\n")).toBe(llmsTxt());
  });

  it("states the limits", () => {
    const text = llmsTxt();
    expect(text).toContain("not HIPAA compliant");
    expect(text).toContain("simple electronic signatures");
    expect(text).toContain("not affiliated");
    expect(text).toContain("cloud is not open yet");
    expect(text).toContain(CHECKED_ON);
  });
});

describe("price facts", () => {
  it("keeps the figures checked on 2 December 2026", () => {
    expect(VENDORS.honeybook.plans.map((p) => [p.monthly, p.annualPerMonth])).toEqual([
      [36, 29],
      [59, 49],
      [129, 109],
    ]);
    expect(VENDORS.dubsado.plans.map((p) => p.annualTotal)).toEqual([335, 525]);
    expect(VENDORS.moxie.plans.map((p) => p.monthly)).toEqual([12, 25, 40]);
    expect(VENDORS.bonsai.plans.map((p) => [p.monthly, p.annualPerMonth])).toEqual([
      [15, 9],
      [25, 19],
    ]);
    expect(entryPrice(VENDORS.honeybook)).toBe("$36/mo ($29/mo yearly)");
    expect(entryPrice(VENDORS.dubsado)).toBe("$35/mo ($335/yr)");
  });

  it("marks exactly one row as ours and cites every competitor", () => {
    expect(COMPARED.filter((k) => VENDORS[k].ours)).toEqual(["clientoro"]);
    for (const k of COMPARED.filter((k) => k !== "clientoro")) {
      expect(VENDORS[k].sources.length).toBeGreaterThan(0);
    }
  });
});

describe("README", () => {
  it("shows the same entry prices as the site", () => {
    const readme = readFileSync(path.join(process.cwd(), "README.md"), "utf8");
    expect(readme).toContain("open-source HoneyBook & Dubsado alternative".replace(/^o/, "O"));
    expect(readme).toContain("checked on 2 December 2026");
    expect(readme).toContain("not affiliated with HoneyBook");
    for (const k of COMPARED) {
      expect(readme).toContain(entryPrice(VENDORS[k]));
      for (const cell of [
        VENDORS[k].automationsFrom,
        VENDORS[k].eSign,
        VENDORS[k].payments,
        VENDORS[k].importer,
      ]) {
        expect(readme).toContain(cell);
      }
    }
  });
});

describe("Coolify compose file", () => {
  const appEnvKeys = (file: string) => {
    const text = readFileSync(path.join(process.cwd(), file), "utf8");
    const block = text.split("x-app-env: &app-env")[1]!.split(/\n\S/)[0]!;
    return [...block.matchAll(/^ {2}([A-Z][A-Z0-9_]+):/gm)].map((m) => m[1]).sort();
  };

  it("gives the app the same settings as docker-compose.yml", () => {
    expect(appEnvKeys("docker-compose.coolify.yml")).toEqual(appEnvKeys("docker-compose.yml"));
  });

  it("publishes no web port and requires real email", () => {
    const text = readFileSync(path.join(process.cwd(), "docker-compose.coolify.yml"), "utf8");
    expect(text).not.toMatch(/^\s+ports:/m);
    expect(text).not.toContain("mailpit");
    expect(text).toContain("SMTP_URL: ${SMTP_URL:?}");
  });
});
