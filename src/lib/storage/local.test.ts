import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { localStorage } from "./index";

const root = await mkdtemp(path.join(tmpdir(), "clientoro-storage-"));
afterAll(() => rm(root, { recursive: true, force: true }));

describe("local disk storage", () => {
  const storage = localStorage(root);

  it("stores, overwrites, reads and deletes, leaving no temporary files", async () => {
    await storage.put(
      "ws/contracts/a/signed.pdf",
      new TextEncoder().encode("first"),
      "application/pdf",
    );
    await storage.put(
      "ws/contracts/a/signed.pdf",
      new TextEncoder().encode("second"),
      "application/pdf",
    );
    expect(new TextDecoder().decode((await storage.get("ws/contracts/a/signed.pdf"))!)).toBe(
      "second",
    );
    expect(await readdir(path.join(root, "ws", "contracts", "a"))).toEqual(["signed.pdf"]);
    await storage.delete("ws/contracts/a/signed.pdf");
    expect(await storage.get("ws/contracts/a/signed.pdf")).toBeNull();
  });

  it("refuses keys that climb out of the folder", async () => {
    await expect(storage.get("../outside")).rejects.toThrow("Unsafe storage key");
  });
});
