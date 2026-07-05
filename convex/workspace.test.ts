import { describe, expect, it } from "vitest";
import { isVisibleRosterStudent } from "./workspace";

describe("isVisibleRosterStudent", () => {
  it("only exposes active Clerk-backed students", () => {
    expect(isVisibleRosterStudent({ status: "active", clerkUserId: "user_1" })).toBe(true);
    expect(isVisibleRosterStudent({ status: "active" })).toBe(false);
    expect(isVisibleRosterStudent({ status: "inactive", clerkUserId: "user_1" })).toBe(false);
  });
});
