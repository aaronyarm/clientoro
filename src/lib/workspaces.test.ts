import { describe, expect, it } from "vitest";
import { slugify, uniqueSlug } from "./workspaces";

describe("slugify", () => {
  it("lowercases, strips accents and joins words with dashes", () => {
    expect(slugify("Ana's Café & Studio")).toBe("ana-s-cafe-studio");
  });

  it("falls back when nothing usable is left", () => {
    expect(slugify("!!!")).toBe("studio");
  });

  it("caps the length without a trailing dash", () => {
    const slug = slugify("a".repeat(47) + " b");
    expect(slug.length).toBeLessThanOrEqual(48);
    expect(slug.endsWith("-")).toBe(false);
  });

  it("uniqueSlug adds a suffix", () => {
    expect(uniqueSlug("Northlight Studio")).toMatch(/^northlight-studio-[0-9a-f]{6}$/);
  });
});
