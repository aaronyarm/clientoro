import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Private object storage. Keys are workspace-scoped paths like
 * "<workspace>/contracts/<id>/signed.pdf". Nothing here is ever public:
 * files are served through routes that check access first.
 */
export interface Storage {
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  /** Returns null when the object does not exist. */
  get(key: string): Promise<Uint8Array | null>;
  /** Removes the object. Missing objects are not an error. */
  delete(key: string): Promise<void>;
}

const SAFE_KEY = /^[a-zA-Z0-9][a-zA-Z0-9/_.-]*$/;
export function assertSafeKey(key: string) {
  if (!SAFE_KEY.test(key) || key.includes("..")) throw new Error(`Unsafe storage key: ${key}`);
}

export function memoryStorage(): Storage & { objects: Map<string, Uint8Array> } {
  const objects = new Map<string, Uint8Array>();
  return {
    objects,
    async put(key, bytes) {
      assertSafeKey(key);
      objects.set(key, new Uint8Array(bytes));
    },
    async get(key) {
      assertSafeKey(key);
      const value = objects.get(key);
      return value ? new Uint8Array(value) : null;
    },
    async delete(key) {
      assertSafeKey(key);
      objects.delete(key);
    },
  };
}

/** Files on local disk: the default for docker compose (a volume) and `pnpm dev`. */
export function localStorage(root: string): Storage {
  const resolve = (key: string) => {
    assertSafeKey(key);
    return path.join(root, ...key.split("/"));
  };
  return {
    async put(key, bytes) {
      const file = resolve(key);
      await mkdir(path.dirname(file), { recursive: true });
      // Write beside the target, then rename, so a crash never leaves half a file.
      const temp = `${file}.${crypto.randomUUID()}.tmp`;
      await writeFile(temp, bytes);
      await rename(temp, file);
    },
    async get(key) {
      try {
        return new Uint8Array(await readFile(resolve(key)));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw error;
      }
    },
    async delete(key) {
      await rm(resolve(key), { force: true });
    },
  };
}
