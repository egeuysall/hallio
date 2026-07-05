import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { v } from "convex/values";
import { parseAuthIdentity, type AuthContext } from "./auth";
import { canUseDestination } from "./permissions";

declare const process: { env: { PASS_CODE_SECRET?: string } };
const openStatuses = new Set(["waiting", "active", "overdue"]);

export const syncMe = mutation({
  args: { displayName: v.string(), email: v.string() },
  handler: async (ctx, args) => {
    const auth = await requireAuth(ctx);
    const existing = await ctx.db
      .query("users")
      .withIndex("by_school_clerkUserId", (q) =>
        q.eq("schoolId", auth.schoolId).eq("clerkUserId", auth.clerkUserId)
      )
      .unique();
    const values = {
      clerkUserId: auth.clerkUserId,
      schoolId: auth.schoolId,
      role: auth.role,
      email: cleanText(args.email, 254),
      displayName: cleanText(args.displayName, 80),
      status: "active" as const
    };

    if (existing) await ctx.db.patch(existing._id, values);
    else await ctx.db.insert("users", values);

    if (auth.role === "student") {
      const student = await ctx.db
        .query("students")
        .withIndex("by_school_studentId", (q) => q.eq("schoolId", auth.schoolId))
        .filter((q) => q.eq(q.field("email"), values.email))
        .first();
      if (student) await ctx.db.patch(student._id, { clerkUserId: auth.clerkUserId });
    }
  }
});

export const dashboard = query({
  args: {},
  handler: async (ctx) => {
    const auth = await requireAuth(ctx);
    const user = await ctx.db
      .query("users")
      .withIndex("by_school_clerkUserId", (q) =>
        q.eq("schoolId", auth.schoolId).eq("clerkUserId", auth.clerkUserId)
      )
      .unique();
    if (!user) return null;

    const allClasses = await ctx.db
      .query("classes")
      .withIndex("by_school", (q) => q.eq("schoolId", auth.schoolId))
      .collect();
    const classes = auth.role === "admin"
      ? allClasses
      : auth.role === "teacher"
        ? allClasses.filter((item) => item.teacherClerkUserId === auth.clerkUserId)
        : [];
    const classIds = new Set(classes.map((item) => item._id));
    const allEnrollments = (await Promise.all(
      classes.map((item) =>
        ctx.db.query("enrollments").withIndex("by_class", (q) => q.eq("classId", item._id)).collect()
      )
    )).flat();
    const allowedStudentIds = new Set(allEnrollments.map((item) => item.studentId));
    const activeStudents = (await ctx.db
      .query("students")
      .withIndex("by_school_studentId", (q) => q.eq("schoolId", auth.schoolId))
      .collect()).filter(isVisibleRosterStudent);
    const students = auth.role === "admin"
      ? activeStudents
      : auth.role === "teacher"
        ? activeStudents.filter((item) => allowedStudentIds.has(item._id))
        : activeStudents.filter((item) => item.clerkUserId === auth.clerkUserId);
    const allDestinations = await ctx.db
      .query("destinations")
      .withIndex("by_school", (q) => q.eq("schoolId", auth.schoolId))
      .collect();
    const destinations = allDestinations.filter((destination) => canUseDestination(auth, destination));
    const teachers = auth.role === "admin"
      ? await ctx.db
          .query("users")
          .withIndex("by_school_role", (q) => q.eq("schoolId", auth.schoolId).eq("role", "teacher"))
          .collect()
      : [];
    const schoolPasses = await ctx.db
      .query("passes")
      .withIndex("by_school_status_dueAt", (q) => q.eq("schoolId", auth.schoolId))
      .order("desc")
      .collect();
    const visibleStudentIds = new Set(students.map((item) => item._id));
    const passes = schoolPasses.filter((pass) =>
      auth.role === "admin" || visibleStudentIds.has(pass.studentRef)
    );

    return {
      role: auth.role,
      user,
      classes,
      enrollments: allEnrollments.filter((item) => classIds.has(item.classId)),
      students,
      destinations,
      teachers,
      passes: await Promise.all(passes.map((pass) => passView(ctx, pass)))
    };
  }
});

export const syncOrganizationFromClerk = mutation({
  args: {
    teachers: v.array(v.object({
      clerkUserId: v.string(),
      displayName: v.string(),
      email: v.string()
    })),
    students: v.array(v.object({
      clerkUserId: v.string(),
      displayName: v.string(),
      email: v.string(),
      grade: v.string(),
      schoolStudentId: v.string()
    }))
  },
  handler: async (ctx, args) => {
    const auth = await requireRole(ctx, ["admin"]);
    if (args.students.length > 1000) throw new Error("Roster sync is too large");
    if (args.teachers.length > 250) throw new Error("Teacher sync is too large");
    let teachersSynced = 0;
    for (const teacher of args.teachers) {
      const clerkUserId = cleanText(teacher.clerkUserId, 128);
      const values = {
        clerkUserId,
        schoolId: auth.schoolId,
        role: "teacher" as const,
        email: cleanText(teacher.email, 254),
        displayName: cleanText(teacher.displayName, 80),
        status: "active" as const
      };
      const existing = await ctx.db
        .query("users")
        .withIndex("by_school_clerkUserId", (q) =>
          q.eq("schoolId", auth.schoolId).eq("clerkUserId", clerkUserId)
        )
        .unique();
      if (existing) {
        if (existing.role === "teacher") await ctx.db.patch(existing._id, values);
      } else {
        await ctx.db.insert("users", values);
      }
      teachersSynced += 1;
    }
    const incomingClerkUserIds = new Set<string>();
    let synced = 0;
    for (const student of args.students) {
      const clerkUserId = cleanText(student.clerkUserId, 128);
      incomingClerkUserIds.add(clerkUserId);
      const schoolStudentId = cleanText(student.schoolStudentId, 64);
      const values = {
        schoolId: auth.schoolId,
        clerkUserId,
        schoolStudentId,
        displayName: cleanText(student.displayName, 80),
        grade: cleanText(student.grade, 16),
        email: cleanText(student.email, 254),
        status: "active" as const
      };
      const byClerkUserId = await ctx.db
        .query("students")
        .withIndex("by_school_clerkUserId", (q) =>
          q.eq("schoolId", auth.schoolId).eq("clerkUserId", clerkUserId)
        )
        .unique();
      const existing = byClerkUserId ?? await ctx.db
        .query("students")
        .withIndex("by_school_studentId", (q) =>
          q.eq("schoolId", auth.schoolId).eq("schoolStudentId", schoolStudentId)
        )
        .unique();
      if (existing) await ctx.db.patch(existing._id, values);
      else await ctx.db.insert("students", values);
      synced += 1;
    }
    const existingStudents = await ctx.db
      .query("students")
      .withIndex("by_school_studentId", (q) => q.eq("schoolId", auth.schoolId))
      .collect();
    let deactivated = 0;
    for (const student of existingStudents) {
      if (student.status === "active" && !incomingClerkUserIds.has(student.clerkUserId ?? "")) {
        await ctx.db.patch(student._id, { status: "inactive" });
        const enrollments = await ctx.db
          .query("enrollments")
          .withIndex("by_student", (q) => q.eq("studentId", student._id))
          .collect();
        await Promise.all(enrollments.map((enrollment) => ctx.db.delete(enrollment._id)));
        deactivated += 1;
      }
    }
    return { synced, teachersSynced, deactivated };
  }
});

export const createDestination = mutation({
  args: { name: v.string() },
  handler: async (ctx, args) => {
    const auth = await requireRole(ctx, ["teacher", "admin"]);
    const name = cleanText(args.name, 48);
    const duplicate = await ctx.db
      .query("destinations")
      .withIndex("by_school", (q) => q.eq("schoolId", auth.schoolId))
      .filter((q) => q.eq(q.field("name"), name))
      .first();
    if (duplicate && canUseDestination(auth, duplicate)) return duplicate._id;
    return ctx.db.insert("destinations", {
      schoolId: auth.schoolId,
      name,
      ownerClerkUserId: auth.role === "teacher" ? auth.clerkUserId : undefined
    });
  }
});

export const createClass = mutation({
  args: {
    name: v.string(),
    room: v.string(),
    teacherClerkUserId: v.optional(v.string()),
    studentIds: v.array(v.id("students")),
    weekdays: v.array(v.number()),
    startMinutes: v.number(),
    endMinutes: v.number()
  },
  handler: async (ctx, args) => {
    const auth = await requireRole(ctx, ["teacher", "admin"]);
    if (
      !Number.isInteger(args.startMinutes) ||
      !Number.isInteger(args.endMinutes) ||
      args.startMinutes < 0 ||
      args.endMinutes > 1440 ||
      args.startMinutes >= args.endMinutes
    ) throw new Error("Class time is invalid");
    if (args.weekdays.length === 0 || args.weekdays.some((day) => !Number.isInteger(day) || day < 0 || day > 6)) {
      throw new Error("Class weekdays are invalid");
    }
    const teacherClerkUserId = auth.role === "teacher" ? auth.clerkUserId : cleanText(args.teacherClerkUserId ?? "", 128);
    const teacher = await ctx.db
      .query("users")
      .withIndex("by_school_clerkUserId", (q) =>
        q.eq("schoolId", auth.schoolId).eq("clerkUserId", teacherClerkUserId)
      )
      .unique();
    if (!teacher || teacher.schoolId !== auth.schoolId || teacher.role !== "teacher") {
      throw new Error("Teacher not found");
    }
    const students = await Promise.all(args.studentIds.map((id) => ctx.db.get(id)));
    if (students.some((student) => !student || student.schoolId !== auth.schoolId || !isVisibleRosterStudent(student))) {
      throw new Error("Student not found");
    }
    const classId = await ctx.db.insert("classes", {
      schoolId: auth.schoolId,
      name: cleanText(args.name, 80),
      room: cleanText(args.room, 32),
      teacherClerkUserId: teacher.clerkUserId,
      weekdays: [...new Set(args.weekdays)],
      startMinutes: args.startMinutes,
      endMinutes: args.endMinutes
    });
    await Promise.all(args.studentIds.map((studentId) =>
      ctx.db.insert("enrollments", { schoolId: auth.schoolId, classId, studentId })
    ));
    return classId;
  }
});

export const issuePass = mutation({
  args: {
    classId: v.id("classes"),
    destinationId: v.id("destinations"),
    durationSecs: v.number(),
    studentId: v.id("students")
  },
  handler: async (ctx, args) => {
    const auth = await requireRole(ctx, ["teacher", "admin"]);
    const [schoolClass, destination, student, user] = await Promise.all([
      ctx.db.get(args.classId),
      ctx.db.get(args.destinationId),
      ctx.db.get(args.studentId),
      ctx.db.query("users").withIndex("by_school_clerkUserId", (q) =>
        q.eq("schoolId", auth.schoolId).eq("clerkUserId", auth.clerkUserId)
      ).unique()
    ]);
    if (!schoolClass || schoolClass.schoolId !== auth.schoolId) throw new Error("Class not found");
    if (auth.role === "teacher" && schoolClass.teacherClerkUserId !== auth.clerkUserId) throw new Error("Not authorized");
    if (!destination || destination.schoolId !== auth.schoolId || !canUseDestination(auth, destination)) throw new Error("Destination not found");
    if (!student || student.schoolId !== auth.schoolId || !isVisibleRosterStudent(student)) throw new Error("Student not found");
    if (!user) throw new Error("User profile is not ready");
    const enrollment = await ctx.db
      .query("enrollments")
      .withIndex("by_class", (q) => q.eq("classId", schoolClass._id))
      .filter((q) => q.eq(q.field("studentId"), student._id))
      .first();
    if (!enrollment) throw new Error("Student is not enrolled in this class");
    const now = Date.now();
    const existing = await ctx.db
      .query("passes")
      .withIndex("by_school_student_createdAt", (q) =>
        q.eq("schoolId", auth.schoolId).eq("studentRef", student._id)
      )
      .filter((q) => q.or(
        q.and(q.eq(q.field("status"), "waiting"), q.gt(q.field("expiresAt"), now)),
        q.eq(q.field("status"), "active"),
        q.eq(q.field("status"), "overdue")
      ))
      .first();
    if (existing) throw new Error("Student already has an open pass");
    if (!Number.isInteger(args.durationSecs) || args.durationSecs < 60 || args.durationSecs > 1800) {
      throw new Error("Duration is invalid");
    }
    const displayCode = randomCode();
    const passId = await ctx.db.insert("passes", {
      schoolId: auth.schoolId,
      studentRef: student._id,
      issuedBy: user._id,
      codeHash: await hashCode(displayCode, auth.schoolId),
      destination: destination.name,
      durationSecs: args.durationSecs,
      status: "waiting",
      createdAt: now,
      expiresAt: now + 15 * 60 * 1000
    });
    const pass = await ctx.db.get(passId);
    if (!pass) throw new Error("Pass creation failed");
    return { displayCode, pass: await passView(ctx, pass) };
  }
});

export const cancelPass = mutation({
  args: { passId: v.id("passes") },
  handler: async (ctx, args) => {
    const auth = await requireRole(ctx, ["teacher", "admin"]);
    const pass = await ctx.db.get(args.passId);
    if (!pass || pass.schoolId !== auth.schoolId) throw new Error("Pass not found");
    const issuer = await ctx.db.get(pass.issuedBy);
    if (auth.role === "teacher" && issuer?.clerkUserId !== auth.clerkUserId) throw new Error("Not authorized");
    const status = visiblePassStatus(pass);
    if (!openStatuses.has(status)) throw new Error("Pass is already closed");
    await ctx.db.patch(pass._id, { status: "canceled", canceledAt: Date.now() });
  }
});

export const checkOut = mutation({
  args: { code: v.string() },
  handler: async (ctx, args) => {
    const auth = await requireRole(ctx, ["student"]);
    await assertCodeAttemptAllowed(ctx, auth);
    const student = await ctx.db
      .query("students")
      .withIndex("by_school_clerkUserId", (q) =>
        q.eq("schoolId", auth.schoolId).eq("clerkUserId", auth.clerkUserId)
      )
      .unique();
    if (!student || !isVisibleRosterStudent(student)) throw new Error("Student profile is not linked");
    const code = normalizeCode(args.code);
    if (!code) {
      await recordCodeAttempt(ctx, auth, false);
      throw new Error("Invalid pass code");
    }
    const codeHash = await hashCode(code, auth.schoolId);
    const pass = await ctx.db
      .query("passes")
      .withIndex("by_school_codeHash", (q) =>
        q.eq("schoolId", auth.schoolId).eq("codeHash", codeHash)
      )
      .unique();
    if (!pass || pass.studentRef !== student._id || pass.status !== "waiting" || pass.expiresAt <= Date.now()) {
      await recordCodeAttempt(ctx, auth, false);
      throw new Error("Invalid pass code");
    }
    const now = Date.now();
    await ctx.db.patch(pass._id, { status: "active", checkedOutAt: now, dueAt: now + pass.durationSecs * 1000 });
    await recordCodeAttempt(ctx, auth, true);
    return pass._id;
  }
});

export const checkIn = mutation({
  args: { passId: v.id("passes") },
  handler: async (ctx, args) => {
    const auth = await requireRole(ctx, ["student"]);
    const [pass, student] = await Promise.all([
      ctx.db.get(args.passId),
      ctx.db.query("students").withIndex("by_school_clerkUserId", (q) =>
        q.eq("schoolId", auth.schoolId).eq("clerkUserId", auth.clerkUserId)
      ).unique()
    ]);
    if (!pass || !student || !isVisibleRosterStudent(student) || pass.studentRef !== student._id || !openStatuses.has(pass.status)) {
      throw new Error("No active pass found");
    }
    await ctx.db.patch(pass._id, { status: "returned", checkedInAt: Date.now() });
  }
});

async function requireAuth(ctx: { auth: { getUserIdentity: () => Promise<unknown> } }): Promise<AuthContext> {
  const identity = await ctx.auth.getUserIdentity() as Record<string, unknown> | null;
  return parseAuthIdentity(identity);
}

async function requireRole(
  ctx: { auth: { getUserIdentity: () => Promise<unknown> } },
  roles: Array<AuthContext["role"]>
) {
  const auth = await requireAuth(ctx);
  if (!roles.includes(auth.role)) throw new Error("Not authorized");
  return auth;
}

async function passView(ctx: Pick<QueryCtx, "db">, pass: Doc<"passes">) {
  const [student, issuer] = await Promise.all([ctx.db.get(pass.studentRef), ctx.db.get(pass.issuedBy)]);
  return { ...pass, status: visiblePassStatus(pass), studentName: student?.displayName ?? "Unknown", schoolStudentId: student?.schoolStudentId ?? "", issuedByName: issuer?.displayName ?? "Unknown" };
}

export function isVisibleRosterStudent(student: { status: string; clerkUserId?: string }) {
  return student.status === "active" && typeof student.clerkUserId === "string" && student.clerkUserId.length > 0;
}

function cleanText(value: string, maxLength: number) {
  const cleaned = value.trim();
  if (!cleaned || cleaned.length > maxLength) throw new Error("Value is invalid");
  return cleaned;
}

function randomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 5 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
}

function visiblePassStatus(pass: Doc<"passes">) {
  const now = Date.now();
  if (pass.status === "waiting" && pass.expiresAt <= now) return "expired";
  if (pass.status === "active" && pass.dueAt !== undefined && pass.dueAt <= now) return "overdue";
  return pass.status;
}

function normalizeCode(code: string) {
  const normalized = code.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  return /^[A-Z2-9]{5}$/.test(normalized) ? normalized : undefined;
}

async function assertCodeAttemptAllowed(ctx: { db: QueryCtx["db"] }, auth: AuthContext) {
  const since = Date.now() - 15 * 60 * 1000;
  const attempts = await ctx.db
    .query("passAttempts")
    .withIndex("by_school_user_createdAt", (q) =>
      q.eq("schoolId", auth.schoolId).eq("clerkUserId", auth.clerkUserId).gte("createdAt", since)
    )
    .collect();
  if (attempts.filter((attempt) => !attempt.success).length >= 10) throw new Error("Too many attempts. Try again later.");
}

async function recordCodeAttempt(ctx: { db: MutationCtx["db"] }, auth: AuthContext, success: boolean) {
  await ctx.db.insert("passAttempts", {
    schoolId: auth.schoolId,
    clerkUserId: auth.clerkUserId,
    createdAt: Date.now(),
    success
  });
}

async function hashCode(code: string, schoolId: string) {
  if (!process.env.PASS_CODE_SECRET) throw new Error("PASS_CODE_SECRET is not configured");
  const input = `${process.env.PASS_CODE_SECRET}:${schoolId}:${code}`;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
