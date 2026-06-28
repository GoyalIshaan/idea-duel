import { describe, expect, it } from "vitest";
import { hashSessionToken, normalizeEmail } from "@/lib/auth";

describe("auth helpers", () => {
  it("normalizes account emails", () => {
    expect(normalizeEmail("  USER@Example.COM ")).toBe("user@example.com");
  });

  it("hashes session tokens without returning the raw token", () => {
    const hash = hashSessionToken("secret-token");
    expect(hash).toHaveLength(64);
    expect(hash).not.toContain("secret-token");
    expect(hashSessionToken("secret-token")).toBe(hash);
  });
});
