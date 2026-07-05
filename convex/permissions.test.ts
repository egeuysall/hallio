import { describe, expect, it } from "vitest";
import { canUseDestination } from "./permissions";

describe("canUseDestination", () => {
  it("keeps teacher destinations scoped while admins keep school-wide access", () => {
    expect(canUseDestination({ role: "admin", clerkUserId: "admin" }, { ownerClerkUserId: "teacher-1" })).toBe(true);
    expect(canUseDestination({ role: "teacher", clerkUserId: "teacher-1" }, { ownerClerkUserId: "teacher-1" })).toBe(true);
    expect(canUseDestination({ role: "teacher", clerkUserId: "teacher-1" }, {})).toBe(true);
    expect(canUseDestination({ role: "teacher", clerkUserId: "teacher-1" }, { ownerClerkUserId: "teacher-2" })).toBe(false);
  });
});
