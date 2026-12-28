import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * Admin sign-in with one shared password (ADMIN_PASSWORD).
 *
 * The cookie holds an expiry time and a signature, never the password. The
 * signing key mixes in the password, so changing it signs everyone out.
 */
export const ADMIN_COOKIE = "admin_session";
export const ADMIN_SESSION_SECONDS = 14 * 24 * 60 * 60;

function adminPassword(): string | null {
  return process.env.ADMIN_PASSWORD?.trim() || null;
}

function signingKey(): Buffer | null {
  const password = adminPassword();
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!password || !secret) return null;
  return createHmac("sha256", secret).update(`admin-session:${password}`).digest();
}

/** Compares hashes, so the time taken says nothing about length or content. */
function sameText(a: string, b: string): boolean {
  const hash = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(hash(a), hash(b));
}

/** False when either env var is missing, in which case nobody can sign in. */
export function isAdminLoginConfigured(): boolean {
  return signingKey() !== null;
}

export function isCorrectPassword(attempt: string): boolean {
  const password = adminPassword();
  return password !== null && sameText(attempt, password);
}

function sign(expires: string, key: Buffer): string {
  return createHmac("sha256", key).update(expires).digest("base64url");
}

export function createSessionToken(now = Date.now()): string {
  const key = signingKey();
  if (!key) throw new Error("ADMIN_PASSWORD and SUPABASE_SERVICE_ROLE_KEY must be set");
  const expires = String(now + ADMIN_SESSION_SECONDS * 1000);
  return `${expires}.${sign(expires, key)}`;
}

export function isValidSessionToken(token: string | undefined, now = Date.now()): boolean {
  const key = signingKey();
  if (!key || !token) return false;
  const [expires, signature, ...rest] = token.split(".");
  if (!expires || !signature || rest.length > 0 || !/^\d+$/.test(expires)) return false;
  return sameText(signature, sign(expires, key)) && Number(expires) > now;
}
