export type AuthContext = { clerkUserId: string; schoolId: string; role: "student" | "teacher" | "admin" };

export function parseAuthIdentity(identity: Record<string, unknown> | null): AuthContext {
  if (!identity || typeof identity.subject !== "string") throw new Error("Not authenticated");
  const compactOrg = isRecord(identity.o) ? identity.o : undefined;
  const schoolId = stringValue(identity.org_id) ?? stringValue(compactOrg?.id);
  const rawRole = stringValue(identity.org_role) ?? stringValue(compactOrg?.rol);
  if (!schoolId || !rawRole) throw new Error("Select a school organization");
  return { clerkUserId: identity.subject, schoolId, role: normalizeRole(rawRole) };
}

function normalizeRole(role: string): AuthContext["role"] {
  if (role === "org:admin" || role === "admin") return "admin";
  if (role === "org:teacher" || role === "teacher") return "teacher";
  return "student";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function stringValue(value: unknown) {
  return typeof value === "string" && value ? value : undefined;
}
