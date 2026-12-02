import "server-only";
import path from "node:path";
import { localStorage, type Storage } from "./index";
import { s3Storage } from "./s3";

const globalForStorage = globalThis as unknown as { clientoroStorage?: Storage };

/**
 * The app's storage, chosen from the environment on first use:
 * STORAGE_DRIVER=s3 (default when S3_ENDPOINT or S3_ACCESS_KEY_ID is set) or local.
 */
export function getStorage(): Storage {
  if (!globalForStorage.clientoroStorage) {
    const driver =
      process.env.STORAGE_DRIVER ??
      (process.env.S3_ENDPOINT || process.env.S3_ACCESS_KEY_ID ? "s3" : "local");
    globalForStorage.clientoroStorage =
      driver === "s3"
        ? s3Storage({
            endpoint: process.env.S3_ENDPOINT || undefined,
            region: process.env.S3_REGION || "us-east-1",
            bucket: process.env.S3_BUCKET || "clientoro",
            accessKeyId: process.env.S3_ACCESS_KEY_ID || undefined,
            secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || undefined,
          })
        : localStorage(process.env.STORAGE_DIR || path.join(process.cwd(), "data", "storage"));
  }
  return globalForStorage.clientoroStorage;
}
