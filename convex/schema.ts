import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  users: defineTable({
    clerkUserId: v.string(),
    schoolId: v.string(),
    role: v.union(v.literal("student"), v.literal("teacher"), v.literal("admin")),
    email: v.string(),
    displayName: v.string(),
    status: v.union(v.literal("active"), v.literal("disabled"))
  })
    .index("by_school_clerkUserId", ["schoolId", "clerkUserId"])
    .index("by_school_role", ["schoolId", "role"]),

  students: defineTable({
    schoolId: v.string(),
    schoolStudentId: v.string(),
    clerkUserId: v.optional(v.string()),
    createdByClerkUserId: v.optional(v.string()),
    displayName: v.string(),
    grade: v.string(),
    email: v.string(),
    status: v.union(v.literal("active"), v.literal("inactive"))
  })
    .index("by_school_studentId", ["schoolId", "schoolStudentId"])
    .index("by_school_clerkUserId", ["schoolId", "clerkUserId"]),

  classes: defineTable({
    schoolId: v.string(),
    name: v.string(),
    room: v.string(),
    teacherClerkUserId: v.string(),
    weekdays: v.array(v.number()),
    startMinutes: v.number(),
    endMinutes: v.number()
  })
    .index("by_school", ["schoolId"])
    .index("by_teacher", ["schoolId", "teacherClerkUserId"]),

  enrollments: defineTable({
    schoolId: v.string(),
    classId: v.id("classes"),
    studentId: v.id("students")
  })
    .index("by_class", ["classId"])
    .index("by_student", ["studentId"]),

  destinations: defineTable({
    schoolId: v.string(),
    name: v.string(),
    ownerClerkUserId: v.optional(v.string())
  }).index("by_school", ["schoolId"]),

  passes: defineTable({
    schoolId: v.string(),
    studentRef: v.id("students"),
    issuedBy: v.id("users"),
    codeHash: v.string(),
    destination: v.string(),
    durationSecs: v.number(),
    status: v.union(
      v.literal("waiting"),
      v.literal("active"),
      v.literal("overdue"),
      v.literal("returned"),
      v.literal("expired"),
      v.literal("canceled")
    ),
    createdAt: v.number(),
    expiresAt: v.number(),
    checkedOutAt: v.optional(v.number()),
    dueAt: v.optional(v.number()),
    checkedInAt: v.optional(v.number()),
    canceledAt: v.optional(v.number())
  })
    .index("by_school_codeHash", ["schoolId", "codeHash"])
    .index("by_school_status_dueAt", ["schoolId", "status", "dueAt"])
    .index("by_school_student_createdAt", ["schoolId", "studentRef", "createdAt"])
    .index("by_school_issuedBy_createdAt", ["schoolId", "issuedBy", "createdAt"]),

  passAttempts: defineTable({
    schoolId: v.string(),
    clerkUserId: v.string(),
    createdAt: v.number(),
    success: v.boolean()
  }).index("by_school_user_createdAt", ["schoolId", "clerkUserId", "createdAt"])
});
