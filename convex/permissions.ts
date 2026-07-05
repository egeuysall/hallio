import type { AuthContext } from "./auth";

export function canUseDestination(
  auth: Pick<AuthContext, "role" | "clerkUserId">,
  destination: { ownerClerkUserId?: string }
) {
  return auth.role === "admin" || !destination.ownerClerkUserId || destination.ownerClerkUserId === auth.clerkUserId;
}
