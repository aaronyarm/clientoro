import { createHash, randomBytes } from "node:crypto";

export function sha256Hex(data: string | Uint8Array): string {
  return createHash("sha256").update(data).digest("hex");
}

/** A 192-bit URL-safe token for public links. */
export function newPublicToken(): string {
  return randomBytes(24).toString("base64url");
}

/** Public tokens are exactly 32 URL-safe characters; anything else is not looked up. */
export function isPublicToken(value: string): boolean {
  return /^[A-Za-z0-9_-]{32}$/.test(value);
}

/**
 * The canonical text of a contract the client signs. Its SHA-256 is the
 * document hash recorded at send time and in every signature event.
 */
export function documentSnapshot(title: string, body: string): string {
  return `clientoro-contract-v1\n${title}\n\n${body}`;
}

export function documentHash(title: string, body: string): string {
  return sha256Hex(documentSnapshot(title, body));
}
