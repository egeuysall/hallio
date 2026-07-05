## Overview

hallio.co replaces paper hall passes with a real-time digital system. Teachers enter a student ID, the app resolves it to a name and profile via Convex, generates a short pass code, and the student checks out and back in from their own device. Status is tracked live across all connected clients with no polling. Convex reactive queries push updates instantly.

## Problem

Paper hall passes are slow to write, trivially forgeable, and invisible the moment a student walks out the door. Teachers have no passive awareness of who is out, how long they have been gone, or whether they are overdue without interrupting class to check.

The solution must be faster than paper, accountable by default, and require zero teacher overhead after setup.

## Solution

A web application with three role-gated views served from a single Next.js deployment.

Teachers enter a student ID, the system resolves the student's name from Convex, selects a destination and duration, and issues a short alphanumeric pass code. The student enters that code on their device, checks out, watches a live countdown, and checks back in when they return.

All state lives in Convex and streams reactively to every connected client in real time.

The design takes inspiration from Vercel's physical and digital hybrid aesthetic. Instead of displaying a standard confirmation screen, passes appear as draggable hall pass cards rendered using React Three Fiber and Rapier physics, giving them a more tangible feel.

## Authentication and Roles

Clerk handles authentication and role management.

**Teacher** (`role: "teacher"`) can issue hall passes and view the live status dashboard.

**Student** (`role: "student"`) can check out, check back in, and access only their own passes.

**Admin** (`role: "admin"`) has read-only access to pass history and aggregate statistics.

Students self-register using their school email address. Teachers are provisioned by administrators.

Role enforcement exists at two layers: Next.js middleware using Clerk's `auth()`, and Convex queries and mutations using `ctx.auth`.

## Data Model

```json
{
  "students": {
    "_id": "Convex ID",
    "studentId": "string",
    "clerkUserId": "string",
    "name": "string",
    "grade": "string",
    "email": "string"
  },
  "passes": {
    "_id": "Convex ID",
    "code": "string",
    "studentId": "string",
    "studentName": "string",
    "issuedBy": "string",
    "destination": "string",
    "durationSecs": "number",
    "status": "waiting | active | overdue | returned",
    "checkedOutAt": "number | null",
    "checkedInAt": "number | null",
    "createdAt": "number"
  }
}
```

Indexes: `passes.by_code`, `passes.by_status`, `students.by_studentId`

## Core Flow

1. Teacher enters a 5-digit student ID.
2. `resolveStudent` returns the student's name and grade.
3. Teacher selects a destination and duration.
4. `createPass` generates a unique 5-character code and stores the pass.
5. A 3D hall pass card animates into view using React Three Fiber and Rapier.
6. Student enters the code and checks out.
7. `checkOut` marks the pass as active and records `checkedOutAt`.
8. A Convex scheduled function automatically marks overdue passes.
9. Student checks back in.
10. `checkIn` records the return time and updates status.
11. Teacher dashboards update instantly through reactive queries.

## Tech Stack

Next.js 14 App Router handles routing, middleware, and React Server Components. React Native with Expo powers the student-facing mobile application. Clerk manages authentication and roles. Resend handles notifications and alerts. Convex serves as the reactive backend with scheduling. React Three Fiber and Rapier drive the interactive hall pass card. Tailwind CSS and NativeWind provide a shared styling system. Vercel handles deployment and edge middleware.

Convex functions run independently from Vercel. Server Components access Convex through the HTTP client. Client Components use `useQuery()` and `useMutation()`. React Native connects through `convex/react-native`. Resend emails are triggered through Convex actions.

## Design Direction

The interface takes inspiration from the Vercel Ship 2024 event badge. The hall pass appears as a physical card suspended from a lanyard, with Rapier rope joints simulating hanging physics, MeshLine rendering the lanyard, CatmullRomCurve3 driving rope geometry, and Drei RenderTexture dynamically rendering student names and pass codes onto the card surface.

Outside the 3D experience, the interface is intentionally minimal: black and white base palette, single accent color, monospaced pass codes, large countdown timers, thin borders, generous whitespace.

## Scheduled Overdue Detection

Overdue state is enforced server-side rather than relying on connected clients.

```ts
await ctx.scheduler.runAfter(pass.durationSecs * 1000, api.passes.markOverdue, { passId });
```

`markOverdue` verifies that the pass is still active before updating status. If the student has already returned, the function exits without changes.

## Key Convex Functions

`resolveStudent` is a teacher-only query that returns the student's name and grade.

`createPass` resolves the student ID, generates a unique pass code, creates the pass record, and schedules overdue detection.

`checkOut` validates the code, ensures the pass is in a waiting state, records the checkout timestamp, and marks the pass active.

`checkIn` verifies the student's identity, records the return timestamp, and marks the pass returned.

## CAC Alignment

hallio.co solves a real and universal classroom problem. The scope is contained: three views, one data model, one deployment. No AI is required, it is a fully deterministic system. It collects no location data or surveillance of any kind. The complete lifecycle can be demonstrated to judges in under three minutes.

## Timeline

### Week 1: Build

Monday, Next.js, Convex, and Clerk setup plus schema design. Tuesday, student lookup and pass creation. Wednesday, 3D pass card and lanyard physics. Thursday, checkout, check-in, countdown, and overdue scheduling. Friday, admin dashboard and analytics. Weekend, polish, testing, and mobile responsiveness.

### Week 2: Demo and Submit

Monday, record demo video. Tuesday, write CAC submission. Wednesday, production deployment. Thursday, submit. Friday, buffer.
