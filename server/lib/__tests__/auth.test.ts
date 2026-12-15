import { beforeAll, describe, expect, it } from "vitest";
import {
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from "../auth.js";

describe("auth password and JWT helpers", () => {
  beforeAll(() => {
    process.env.AUTH_SECRET = "test-secret-with-at-least-32-characters-long";
  });

  it("hashes and verifies Demo123! with scrypt", () => {
    const hash = hashPassword("Demo123!");
    expect(hash).toContain(":");
    expect(verifyPassword("Demo123!", hash)).toBe(true);
    expect(verifyPassword("WrongPass!", hash)).toBe(false);
    expect(verifyPassword("Demo123!", "malformed")).toBe(false);
  });

  it("signs and verifies a session token round-trip", async () => {
    const session = {
      email: "bilal@shifacare.example",
      name: "Bilal Hassan",
      role: "patient" as const,
      doctorId: null,
    };
    const token = await signSessionToken(session);
    const verified = await verifySessionToken(token);
    expect(verified).toEqual(session);

    const invalid = await verifySessionToken(`${token}tampered`);
    expect(invalid).toBeNull();
  });
});
