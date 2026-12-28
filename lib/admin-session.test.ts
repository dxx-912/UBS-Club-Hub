import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ADMIN_SESSION_SECONDS,
  createSessionToken,
  isAdminLoginConfigured,
  isCorrectPassword,
  isValidSessionToken,
} from "./admin-session";

beforeEach(() => {
  vi.stubEnv("ADMIN_PASSWORD", "test-password!!!");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-secret");
});
afterEach(() => vi.unstubAllEnvs());

describe("admin password", () => {
  it("accepts only the exact password", () => {
    expect(isCorrectPassword("test-password!!!")).toBe(true);
    expect(isCorrectPassword("test-password!!")).toBe(false);
    expect(isCorrectPassword("TEST-PASSWORD!!!")).toBe(false);
    expect(isCorrectPassword("")).toBe(false);
  });

  it("lets nobody in when the password isn't set", () => {
    const token = createSessionToken();
    vi.stubEnv("ADMIN_PASSWORD", "");
    expect(isAdminLoginConfigured()).toBe(false);
    expect(isCorrectPassword("")).toBe(false);
    expect(isValidSessionToken(token)).toBe(false);
    expect(() => createSessionToken()).toThrow();
  });
});

describe("admin session token", () => {
  it("is valid until it expires", () => {
    const token = createSessionToken(1_000);
    const end = 1_000 + ADMIN_SESSION_SECONDS * 1000;
    expect(isValidSessionToken(token, end - 1)).toBe(true);
    expect(isValidSessionToken(token, end)).toBe(false);
  });

  it("rejects missing, malformed and edited tokens", () => {
    const [expires, signature] = createSessionToken().split(".");
    expect(isValidSessionToken(undefined)).toBe(false);
    expect(isValidSessionToken("nonsense")).toBe(false);
    expect(isValidSessionToken(`${expires}.`)).toBe(false);
    expect(isValidSessionToken(`${Number(expires) + 1}.${signature}`)).toBe(false);
    expect(isValidSessionToken(`${expires}.${signature}.x`)).toBe(false);
  });

  it("stops working when the password or the secret changes", () => {
    const token = createSessionToken();
    vi.stubEnv("ADMIN_PASSWORD", "another");
    expect(isValidSessionToken(token)).toBe(false);
    vi.stubEnv("ADMIN_PASSWORD", "test-password!!!");
    expect(isValidSessionToken(token)).toBe(true);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "rotated");
    expect(isValidSessionToken(token)).toBe(false);
  });
});
