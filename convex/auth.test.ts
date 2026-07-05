import { describe, expect, it } from "vitest";
import { parseAuthIdentity } from "./auth";

describe("parseAuthIdentity", () => {
  it("accepts legacy and compact Clerk organization claims", () => {
    expect(parseAuthIdentity({
      subject: "user_1",
      org_id: "org_1",
      org_role: "org:teacher"
    })).toEqual({ clerkUserId: "user_1", schoolId: "org_1", role: "teacher" });

    expect(parseAuthIdentity({
      subject: "user_1",
      o: { id: "org_1", rol: "admin" }
    })).toEqual({ clerkUserId: "user_1", schoolId: "org_1", role: "admin" });
  });
});
