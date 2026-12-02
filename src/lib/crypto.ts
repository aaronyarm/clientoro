import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";

/**
 * Field encryption for secrets kept in the database (Stripe account ids now,
 * OAuth refresh tokens later). ENCRYPTION_KEY is 32 random bytes, given as
 * base64 or hex. Two subkeys are derived from it: one for AES-256-GCM and one
 * for a keyed lookup hash, so a value can be found without decrypting it.
 */
export type FieldKey = { encrypt: Buffer; lookup: Buffer };

export function parseEncryptionKey(raw: string | undefined): FieldKey | null {
  if (!raw || raw.startsWith("change-me")) return null;
  const value = raw.trim();
  const bytes = /^[0-9a-fA-F]{64}$/.test(value)
    ? Buffer.from(value, "hex")
    : Buffer.from(value, "base64");
  if (bytes.length !== 32) return null;
  const derive = (info: string) =>
    Buffer.from(hkdfSync("sha256", bytes, Buffer.alloc(0), info, 32));
  return {
    encrypt: derive("clientoro-field-encryption-v1"),
    lookup: derive("clientoro-field-lookup-v1"),
  };
}

export function encryptField(key: FieldKey, plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key.encrypt, iv);
  const body = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return `v1.${Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url")}`;
}

export function decryptField(key: FieldKey, payload: string): string {
  if (!payload.startsWith("v1.")) throw new Error("Unknown encrypted field format");
  const raw = Buffer.from(payload.slice(3), "base64url");
  const decipher = createDecipheriv("aes-256-gcm", key.encrypt, raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
}

/** Deterministic keyed hash for looking a value up without storing it in clear. */
export function lookupHash(key: FieldKey, value: string): string {
  return createHmac("sha256", key.lookup).update(value).digest("hex");
}
