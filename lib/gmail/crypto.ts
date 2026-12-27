// Server only.
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";

// 256 random bits as 43 URL-safe characters. Also a valid PKCE verifier.
export function randomId() {
  return randomBytes(32).toString("base64url");
}

export function sha256(text: string) {
  return createHash("sha256").update(text).digest("base64url");
}

// PKCE S256: the challenge is the base64url SHA-256 of the verifier.
export const pkceChallenge = sha256;

export function safeEqual(a: string, b: string) {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
}

// AES-256-GCM. `context` is authenticated too, so a sealed value cannot be moved to another record.
export function seal(value: unknown, key: Buffer, context: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv, { authTagLength: 16 });
  cipher.setAAD(Buffer.from(context));
  const data = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return ["v1", ...[iv, cipher.getAuthTag(), data].map((part) => part.toString("base64url"))].join(".");
}

// Throws if the value was changed, belongs to another record, or was sealed with another key.
export function unseal(sealed: string, key: Buffer, context: string): unknown {
  const [version, iv, tag, data] = sealed.split(".");
  if (version !== "v1" || !iv || !tag || !data) throw new Error("Unknown sealed format");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"), { authTagLength: 16 });
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return JSON.parse(Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8"));
}
