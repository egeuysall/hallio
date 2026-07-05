# Hallio Technical Implementation Plan

## Summary

Build Hallio as a responsive Next.js PWA backed by Convex and Clerk. The MVP should avoid Expo/native scope and focus on one production-grade web app: teacher pass issuing, student checkout/check-in, live teacher dashboard, read-only admin history, and a Vercel Ship-inspired 3D hall pass that is purely presentational.

Sources incorporated: [existing PLAN.md](/Users/egeuysal/Developer/hallio/PLAN.md:1), [Vercel 3D badge article](https://r.jina.ai/vercel.com/blog/building-an-interactive-3d-event-badge-with-react-three-fiber), React Three Fiber docs via Context7.

## Key Technical Decisions

- Scaffold a fresh app with `Next.js App Router`, `TypeScript`, `Tailwind`, `Convex`, `Clerk`, `React Three Fiber`, `Drei`, `react-three-rapier`, and `meshline`.
- Treat Convex as the real authorization boundary. Next middleware only redirects users to the right UI.
- Add multi-school tenancy from day one with `schoolId` on users, students, and passes.
- Store pass relations by Convex IDs, not raw student IDs.
- Do not store plaintext pass codes. Show a short code once, store `codeHash = HMAC(secret, normalizedCode)`, and index by `schoolId + codeHash`.
- Build the 3D badge as progressive enhancement. Checkout/check-in must work without WebGL, physics, drag, or animation.

## Data And Backend

Tables:

- `users`: `clerkUserId`, `schoolId`, `role`, `email`, `displayName`, `status`
- `students`: `schoolId`, `schoolStudentId`, optional `userId`, `displayName`, `grade`, `email`, `status`
- `passes`: `schoolId`, `studentRef`, `issuedBy`, `codeHash`, `destination`, `durationSecs`, `status`, `createdAt`, `expiresAt`, optional `checkedOutAt`, `dueAt`, `checkedInAt`, `canceledAt`

Pass statuses:
`waiting | active | overdue | returned | expired | canceled`

Core Convex functions:

- `users.current`: resolves authenticated Clerk identity to local Convex user.
- `students.resolveStudent`: teacher/admin only, validates 5-digit ID, school-scoped.
- `passes.createPass`: teacher only, validates input, creates pass, returns one-time display code.
- `passes.checkOut`: student only, validates code, verifies intended student, transitions `waiting -> active`, schedules overdue check.
- `passes.checkIn`: intended student or teacher override, transitions `active|overdue -> returned`.
- `internal.passes.markOverdue`: internal-only, idempotent, checks active pass and due time.
- `passes.cancelPass`: issuing teacher/admin only.
- `passes.listLive`: teacher/admin live dashboard query.
- `passes.myCurrentPass`: student-only current pass query.

Security requirements:

- Clerk roles must come from private/admin-controlled metadata or Convex-synced user records, not student-controlled metadata.
- Clerk webhooks must verify Svix signatures before mutating Convex users.
- Student lookup and checkout need rate limiting to reduce enumeration and pass-code brute force.
- All errors around invalid codes should be generic.
- Admin access is read-only for pass history and aggregate statistics.

## Frontend And 3D Badge

Routes:

- `/teacher`: resolve student, create pass, show live active/overdue dashboard.
- `/student`: enter pass code, check out, countdown, check in.
- `/admin`: read-only history and aggregate stats.
- `/sign-in`, `/sign-up`, `/onboarding`: Clerk auth and role-aware routing.

3D component boundaries:

- `HallPassPreview`: client-only dynamic wrapper with `ssr: false`.
- `HallPassCanvas`: owns `<Canvas>`, lighting, DPR, fallback, asset preload.
- `BadgePhysicsRig`: Rapier rigid bodies, rope joints, spherical card joint, MeshLine lanyard curve.
- `BadgeCardMesh`: card geometry/materials and dynamic text texture.
- `AccessiblePassSummary`: DOM fallback with student, destination, code, status, countdown.

Vercel badge mechanics to use:

- `Canvas` + `Physics`
- `RigidBody`, `useRopeJoint`, `useSphericalJoint`
- `CatmullRomCurve3` feeding MeshLine points each frame
- pointer drag that switches the card to kinematic movement
- damping and curve interpolation to reduce rope jitter
- dynamic badge text rendered onto the card texture with Drei

Accessibility/performance:

- Respect `prefers-reduced-motion` with a static DOM pass.
- Keep all important pass data outside Canvas for screen readers.
- Use `dpr={[1, 1.5]}` and lazy-load the 3D bundle only after pass creation or when visible.
- Never require dragging the badge for any workflow.
- Disable Rapier debug in production.

## Test Plan

Backend:

- Auth matrix: unauthenticated, wrong role, disabled user, wrong school, admin mutation denial.
- Lifecycle: create, checkout, duplicate checkout, overdue, check-in after overdue, returned pass ignored by overdue job, canceled pass, expired unused pass.
- Validation: malformed student ID, invalid destination, excessive duration, invalid code format.
- Security: code brute-force throttling, student enumeration throttling, cross-school access denial.

Frontend:

- Teacher creates a pass and sees live dashboard update.
- Student checks out and sees countdown.
- Student checks in and teacher dashboard updates.
- Admin can read history but cannot mutate passes.
- Reduced-motion and no-WebGL fallback still show usable pass UI.
- Desktop and mobile Playwright smoke tests have no console errors.

## Assumptions

- MVP is web/PWA only; Expo is deferred unless native app delivery becomes a hard requirement.
- Schools are explicit tenants even for demo data.
- The 3D badge is a visual differentiator, not part of the security model.
- `PLAN.md` should be replaced with this structure before implementation starts.
