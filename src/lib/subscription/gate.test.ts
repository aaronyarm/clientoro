import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// A read-only cloud studio must not create, change or send. Every studio server
// action goes through requireWritableStudio(); only the actions listed here may
// use requireStudioContext(), because they take access away or manage the plan.
const ALLOWED: Record<string, number> = {
  // studio() helper with allowReadOnly, for disconnectStripeAction
  "billing-actions.ts": 1,
  // studio() helper with allowReadOnly, for disconnectCalendarAction
  "forms-actions.ts": 1,
  // revokePortalAccessAction
  "portal-actions.ts": 1,
  // checkout and customer portal: how a read-only studio subscribes
  "plan-actions.ts": 1,
};

describe("read-only gate", () => {
  const dir = path.join("src", "app", "(studio)", "app");
  const files = readdirSync(dir).filter((f) => f.endsWith("actions.ts"));

  it("every studio action file uses the writable gate, with only the listed exceptions", () => {
    expect(files.length).toBeGreaterThanOrEqual(8);
    for (const file of files) {
      const source = readFileSync(path.join(dir, file), "utf8");
      const open = source.match(/requireStudioContext\(\)/g)?.length ?? 0;
      expect({ file, open }).toEqual({ file, open: ALLOWED[file] ?? 0 });
      if (file !== "plan-actions.ts") expect(source).toContain("requireWritableStudio()");
    }
  });

  it("only disconnect actions pass allowReadOnly", () => {
    for (const file of ["billing-actions.ts", "forms-actions.ts"]) {
      const source = readFileSync(path.join(dir, file), "utf8");
      const at = source.indexOf("await studio(true)");
      const before = [...source.slice(0, at).matchAll(/export async function (\w+)/g)].at(-1);
      expect(before?.[1]).toBe(
        file === "billing-actions.ts" ? "disconnectStripeAction" : "disconnectCalendarAction",
      );
      expect(source.match(/studio\(true\)/g)).toHaveLength(1);
    }
  });
});
