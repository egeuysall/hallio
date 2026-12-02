"use client";

import { OrganizationSwitcher, UserButton, useAuth, useOrganization, useUser } from "@clerk/nextjs";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { HallPassPreview } from "./pass3d/hall-pass-preview";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxValue
} from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent,
  SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem,
  SidebarProvider, SidebarTrigger
} from "@/components/ui/sidebar";
import { toast } from "sonner";

type Dashboard = NonNullable<FunctionReturnType<typeof api.workspace.dashboard>>;
type View = "overview" | "live" | "history" | "setup";
type ClerkPerson = { clerkUserId: string; displayName: string; email: string };
type ClerkStudent = ClerkPerson & { grade: string; schoolStudentId: string };
const durations = [300, 600, 900, 1800];
const weekdayOptions = [[1, "Mon"], [2, "Tue"], [3, "Wed"], [4, "Thu"], [5, "Fri"]] as const;
const timeOptions = Array.from({ length: 48 }, (_, index) => minutesToTimeValue(7 * 60 + index * 15));

export function ConvexHallioApp() {
  const { orgId, orgRole } = useAuth();
  const { isAuthenticated: convexAuthenticated } = useConvexAuth();
  const { user } = useUser();
  const syncMe = useMutation(api.workspace.syncMe);
  const hasSchoolOrg = Boolean(orgId && orgRole);
  const canUseWorkspace = hasSchoolOrg && convexAuthenticated;
  const dashboard = useQuery(api.workspace.dashboard, canUseWorkspace ? {} : "skip");
  const issuePass = useMutation(api.workspace.issuePass);
  const checkOut = useMutation(api.workspace.checkOut);
  const checkIn = useMutation(api.workspace.checkIn);
  const cancelPass = useMutation(api.workspace.cancelPass);
  const [view, setView] = useState<View>("overview");
  const [classId, setClassId] = useState("");
  const [studentId, setStudentId] = useState("");
  const [destinationId, setDestinationId] = useState("");
  const [durationSecs, setDurationSecs] = useState(600);
  const [code, setCode] = useState("");
  const [issued, setIssued] = useState<{ code: string; pass: Dashboard["passes"][number] }>();

  useEffect(() => {
    if (!canUseWorkspace || !user) return;
    void syncMe({
      displayName: user.fullName ?? user.primaryEmailAddress?.emailAddress ?? "Hallio user",
      email: user.primaryEmailAddress?.emailAddress ?? `${user.id}@unknown.invalid`
    });
  }, [canUseWorkspace, syncMe, user]);

  const selectedClassId = classId || dashboard?.classes[0]?._id || "";
  const selectedDestinationId = destinationId || dashboard?.destinations[0]?._id || "";

  const classStudents = useMemo(() => {
    if (!dashboard || !selectedClassId) return [];
    const ids = new Set(
      dashboard.enrollments.filter((item) => item.classId === selectedClassId).map((item) => item.studentId)
    );
    return dashboard.students.filter((student) => ids.has(student._id));
  }, [dashboard, selectedClassId]);
  const selectedStudentId = classStudents.some((student) => student._id === studentId)
    ? studentId
    : classStudents[0]?._id ?? "";

  if (!hasSchoolOrg) return <SelectSchool />;
  if (dashboard === undefined || dashboard === null) return <LoadingWorkspace />;

  const openPasses = dashboard.passes.filter((pass) => ["waiting", "active", "overdue"].includes(pass.status));
  const currentClass = dashboard.classes.find(isClassActiveNow);
  const studentPass = dashboard.role === "student" ? openPasses[0] : undefined;

  async function handleIssue() {
    if (!selectedClassId || !selectedStudentId || !selectedDestinationId) return toast.error("Select a class, student, and destination.");
    try {
      const result = await issuePass({
        classId: selectedClassId as Id<"classes">,
        studentId: selectedStudentId as Id<"students">,
        destinationId: selectedDestinationId as Id<"destinations">,
        durationSecs
      });
      setIssued({ code: result.displayCode, pass: result.pass });
      toast.success("Pass issued.");
    } catch (error) {
      toast.error(errorMessage(error, "Unable to issue pass."));
    }
  }

  async function handleCheckout() {
    try {
      await checkOut({ code });
      setCode("");
      toast.success("Checked out successfully.");
    } catch (error) {
      toast.error(errorMessage(error, "Unable to check out."));
    }
  }
  async function handleCancel(passId: Id<"passes">) {
    try {
      await cancelPass({ passId });
      toast.success("Pass canceled.");
    } catch (error) {
      toast.error(errorMessage(error, "Unable to cancel pass."));
    }
  }

  if (issued) {
    const checkoutUrl = `${window.location.origin}/student?code=${issued.code}`;
    return <PassSuccess checkoutUrl={checkoutUrl} code={issued.code} onDone={() => setIssued(undefined)} pass={issued.pass} />;
  }

  return (
    <SidebarProvider style={{ "--sidebar-width": "15rem" } as CSSProperties}>
      <WorkspaceSidebar active={view} count={openPasses.length} onChange={setView} role={dashboard.role} />
      <div className="relative min-w-0 flex-1">
        <SidebarTrigger className="absolute left-3 top-3 z-10 border-0 bg-transparent md:hidden" />
        <main className="flex min-h-svh flex-col gap-5 px-4 pb-6 pt-14 md:p-6">
          <header>
            <h1 className="text-3xl font-normal">Move students with less friction.</h1>
            <p className="mt-1 text-sm text-muted-foreground">Live school data from your active organization.</p>
          </header>
          {view === "overview" && <Summary passes={dashboard.passes} />}
          {view === "overview" && dashboard.role === "student" && (
            <StudentCheckout code={code} onChange={setCode} onCheckout={handleCheckout}
              onCheckIn={() => studentPass && void checkIn({ passId: studentPass._id })} pass={studentPass} />
          )}
          {view === "overview" && dashboard.role !== "student" && (
            <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
              <IssuePassForm classes={dashboard.classes} classId={selectedClassId} currentClass={currentClass}
                destinations={dashboard.destinations} destinationId={selectedDestinationId} durationSecs={durationSecs}
                onClass={(value) => { setClassId(value); setStudentId(""); }} onDestination={setDestinationId}
                onDuration={setDurationSecs} onIssue={handleIssue} onStudent={setStudentId}
                studentId={selectedStudentId} students={classStudents} />
              <PassList onCancel={handleCancel} passes={openPasses} title="Live passes" />
            </div>
          )}
          {view === "live" && <PassList onCancel={dashboard.role !== "student" ? handleCancel : undefined} passes={openPasses} title="Live passes" />}
          {view === "history" && <PassList passes={dashboard.passes} title="Pass history" />}
          {view === "setup" && dashboard.role !== "student" && <SetupData dashboard={dashboard} />}
        </main>
      </div>
    </SidebarProvider>
  );
}

function WorkspaceSidebar({ active, count, onChange, role }: { active: View; count: number; onChange: (view: View) => void; role: Dashboard["role"] }) {
  const items = [
    ["overview", "Overview", "O"], ["live", "Live passes", "L"], ["history", "History", "H"],
    ...(role !== "student" ? [["setup", "Setup", "S"]] : [])
  ] as Array<[View, string, string]>;
  return <Sidebar collapsible="icon">
    <SidebarHeader><div className="flex h-10 items-center gap-1 px-1">
      <div className="min-w-0 flex-1 overflow-hidden group-data-[collapsible=icon]:hidden"><OrganizationSwitcher hidePersonal /></div>
      <SidebarTrigger className="size-7 rounded-sm border-0 bg-transparent p-0 shadow-none hover:bg-sidebar-accent" />
    </div></SidebarHeader>
    <SidebarContent><SidebarGroup><SidebarGroupLabel>Workspace</SidebarGroupLabel><SidebarGroupContent><SidebarMenu>
      {items.map(([id, label, short]) => <SidebarMenuItem key={id}><SidebarMenuButton aria-current={active === id ? "page" : undefined}
        aria-label={label} isActive={active === id} onClick={() => onChange(id)} tooltip={label}>
        <span className="group-data-[collapsible=icon]:hidden">{label}</span><span aria-hidden className="hidden group-data-[collapsible=icon]:inline">{short}</span>
        {id === "live" && <span className="ml-auto text-xs group-data-[collapsible=icon]:hidden">{count}</span>}
      </SidebarMenuButton></SidebarMenuItem>)}
    </SidebarMenu></SidebarGroupContent></SidebarGroup></SidebarContent>
    <SidebarFooter><div className="flex items-center gap-3 p-2"><UserButton /><span className="text-sm capitalize group-data-[collapsible=icon]:hidden">{role}</span></div></SidebarFooter>
  </Sidebar>;
}

function Summary({ passes }: { passes: Dashboard["passes"] }) {
  const values = [
    ["Open now", passes.filter((pass) => ["waiting", "active", "overdue"].includes(pass.status)).length],
    ["Returned", passes.filter((pass) => pass.status === "returned").length],
    ["Overdue", passes.filter((pass) => pass.status === "overdue").length]
  ];
  return <section className="grid grid-cols-3 border-y" aria-label="Pass summary">{values.map(([label, value], index) =>
    <div className={index ? "border-l px-4 py-3" : "py-3 pr-4"} key={label}><p className="mono text-lg">{value}</p><p className="text-xs text-muted-foreground">{label}</p></div>)}</section>;
}

function IssuePassForm(props: {
  classes: Dashboard["classes"]; classId: string; currentClass?: Dashboard["classes"][number];
  destinations: Dashboard["destinations"]; destinationId: string; durationSecs: number;
  onClass: (value: string) => void; onDestination: (value: string) => void; onDuration: (value: number) => void;
  onIssue: () => void; onStudent: (value: string) => void; studentId: string; students: Dashboard["students"];
}) {
  return <Card><CardHeader><CardTitle>Issue pass</CardTitle><CardDescription>Only enrolled students are available.</CardDescription></CardHeader><CardContent className="space-y-4">
    <div className="grid grid-cols-3 border-y py-3 text-sm"><div><span className="text-xs text-muted-foreground">Current class</span><p>{props.currentClass?.name ?? "No active class"}</p></div>
      <div><span className="text-xs text-muted-foreground">Room</span><p>{props.currentClass?.room ?? "—"}</p></div>
      <div><span className="text-xs text-muted-foreground">Ends</span><p className="mono">{props.currentClass ? classEndLabel(props.currentClass) : "—"}</p></div></div>
    <NativeSelect id="class" label="Class" value={props.classId} onChange={props.onClass} options={props.classes.map((item) => [item._id, `${item.name} · ${item.room}`])} />
    <NativeSelect id="student" label="Student" value={props.studentId} onChange={props.onStudent} options={props.students.map((item) => [item._id, `${item.displayName} · Grade ${item.grade}`])} />
    <NativeSelect id="destination" label="Destination" value={props.destinationId} onChange={props.onDestination} options={props.destinations.map((item) => [item._id, item.name])} />
    <NativeSelect id="duration" label="Duration" value={String(props.durationSecs)} onChange={(value) => props.onDuration(Number(value))} options={durations.map((value) => [String(value), `${value / 60} minutes`])} />
    <Button className="w-full" disabled={!props.classId || !props.studentId || !props.destinationId} onClick={props.onIssue}>Issue pass</Button>
  </CardContent></Card>;
}

function NativeSelect({ id, label, onChange, options, value }: { id: string; label: string; onChange: (value: string) => void; options: string[][]; value: string }) {
  return <div className="space-y-2"><Label htmlFor={id}>{label}</Label><select className="h-8 w-full rounded-sm border border-input bg-transparent px-2.5 text-sm" id={id} value={value} onChange={(event) => onChange(event.target.value)}>
    <option value="">Select {label.toLowerCase()}</option>{options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
  </select></div>;
}

function PassList({ onCancel, passes, title }: { onCancel?: (passId: Id<"passes">) => void; passes: Dashboard["passes"]; title: string }) {
  return <Card><CardHeader><CardTitle>{title}</CardTitle><CardDescription>{passes.length} records</CardDescription></CardHeader><CardContent>
    {passes.length === 0 ? <p className="border-t py-6 text-sm text-muted-foreground">No passes yet.</p> : passes.map((pass) => <div className="grid grid-cols-[1fr_auto] border-t py-3" key={pass._id}>
      <div><p className="text-sm font-medium">{pass.studentName}</p><p className="text-xs text-muted-foreground">{pass.destination} · {pass.durationSecs / 60} min</p></div>
      <div className="flex items-center gap-2"><span className="mono text-xs">{pass.status.toUpperCase()}</span>
        {onCancel && ["waiting", "active", "overdue"].includes(pass.status) && <Button size="sm" variant="outline" onClick={() => onCancel(pass._id)}>Cancel</Button>}
      </div>
    </div>)}
  </CardContent></Card>;
}

function StudentCheckout({ code, onChange, onCheckIn, onCheckout, pass }: { code: string; onChange: (value: string) => void; onCheckIn: () => void; onCheckout: () => void; pass?: Dashboard["passes"][number] }) {
  return <Card><CardHeader><CardTitle>Student checkout</CardTitle><CardDescription>{pass ? `${pass.destination} · ${pass.status}` : "Enter the code from your teacher."}</CardDescription></CardHeader><CardContent className="space-y-4">
    <div className="space-y-2"><Label htmlFor="pass-code">Pass code</Label><Input id="pass-code" className="mono uppercase" maxLength={5} value={code} onChange={(event) => onChange(event.target.value)} /></div>
    <div className="flex gap-2"><Button className="flex-1" onClick={onCheckout}>Check out</Button><Button className="flex-1" variant="outline" disabled={!pass} onClick={onCheckIn}>Check in</Button></div>
  </CardContent></Card>;
}

function SetupData({ dashboard }: { dashboard: Dashboard }) {
  const createDestination = useMutation(api.workspace.createDestination);
  const createClass = useMutation(api.workspace.createClass);
  const syncOrganizationFromClerk = useMutation(api.workspace.syncOrganizationFromClerk);
  const { memberships } = useOrganization({
    memberships: { pageSize: 100, keepPreviousData: true }
  });
  const clerkRoster = useMemo(() => parseClerkMemberships(memberships?.data), [memberships?.data]);
  const [teacherId, setTeacherId] = useState("");
  const [studentIds, setStudentIds] = useState<string[]>([]);
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [start, setStart] = useState("08:00");
  const [end, setEnd] = useState("08:50");
  async function submitDestination(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const data = new FormData(form);
    try { await createDestination({ name: String(data.get("name")) }); form.reset(); toast.success("Destination saved."); } catch (e) { toast.error(errorMessage(e)); }
  }
  async function syncClerkStudents() {
    if (dashboard.role !== "admin") return toast.error("Only admins can sync Clerk students.");
    if (clerkRoster.students.length === 0 && clerkRoster.teachers.length === 0) return toast.error("No Clerk teacher or student members found.");
    try {
      const result = await syncOrganizationFromClerk(clerkRoster);
      toast.success(`${result.teachersSynced} teachers and ${result.synced} students synced. ${result.deactivated} stale records hidden.`);
    } catch (e) {
      toast.error(errorMessage(e, "Unable to sync Clerk roster."));
    }
  }
  async function submitClass(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const data = new FormData(form);
    if (dashboard.role === "admin" && !teacherId) return toast.error("Select a teacher.");
    try { await createClass({ name: String(data.get("name")), room: String(data.get("room")), teacherClerkUserId: dashboard.role === "admin" ? teacherId : undefined, studentIds: studentIds as Id<"students">[], weekdays, startMinutes: timeValueToMinutes(start), endMinutes: timeValueToMinutes(end) }); form.reset(); setStudentIds([]); toast.success("Class saved."); } catch (e) { toast.error(errorMessage(e)); }
  }
  return <div className="grid gap-5 xl:grid-cols-3">
    {dashboard.role === "admin" && <ReadinessPanel dashboard={dashboard} clerkStudentCount={clerkRoster.students.length} clerkTeacherCount={clerkRoster.teachers.length} />}
    {dashboard.role === "admin" && <Card><CardHeader><CardTitle>Clerk roster</CardTitle><CardDescription>Roster comes from Clerk organization members.</CardDescription></CardHeader><CardContent className="flex flex-col gap-3">
      <Button type="button" onClick={syncClerkStudents}>Sync Clerk roster</Button>
      <p className="text-sm text-muted-foreground">{clerkRoster.teachers.length} teachers and {clerkRoster.students.length} students found. Students keep IDs, grades, classes, and pass history in Convex.</p>
      {memberships?.hasNextPage && <Button type="button" variant="outline" onClick={() => void memberships.fetchNext()}>Load more Clerk members</Button>}
    </CardContent></Card>}
    <AdminForm title="Add destination" onSubmit={submitDestination}><Input name="name" placeholder="Destination name" required /></AdminForm>
    <div className="grid gap-5 xl:col-span-3 xl:grid-cols-[minmax(340px,420px)_1fr]">
      <AdminForm title="Create class" onSubmit={submitClass}><Input name="name" placeholder="Class name" required /><Input name="room" placeholder="Room" required />
        {dashboard.role === "admin" && <SingleCombobox empty="No teachers yet." label="Teacher" onChange={setTeacherId} options={dashboard.teachers.map((teacher) => [teacher.clerkUserId, teacher.displayName])} placeholder="Teacher" value={teacherId} />}
        <StudentCombobox onChange={setStudentIds} students={dashboard.students.map((student) => [student._id, student.displayName])} value={studentIds} />
        <div className="grid grid-cols-2 gap-2"><TimeCombobox label="Start" onChange={setStart} value={start} /><TimeCombobox label="End" onChange={setEnd} value={end} /></div>
        <WeekdayPicker onChange={setWeekdays} value={weekdays} />
      </AdminForm>
      <DirectoryPanel dashboard={dashboard} />
    </div>
  </div>;
}

function ReadinessPanel({ clerkStudentCount, clerkTeacherCount, dashboard }: { clerkStudentCount: number; clerkTeacherCount: number; dashboard: Dashboard }) {
  const items = [
    ["Clerk teachers", clerkTeacherCount > 0],
    ["Clerk students", clerkStudentCount > 0],
    ["Synced roster", dashboard.students.length > 0],
    ["Teachers", dashboard.teachers.length > 0],
    ["Destinations", dashboard.destinations.length > 0],
    ["Classes", dashboard.classes.length > 0]
  ] as const;
  return <Card><CardHeader><CardTitle>School readiness</CardTitle><CardDescription>Required before issuing real passes.</CardDescription></CardHeader><CardContent className="space-y-2">
    {items.map(([label, ready]) => <div className="flex items-center justify-between border-t py-2 text-sm" key={label}><span>{label}</span><span className={ready ? "text-emerald-700" : "text-muted-foreground"}>{ready ? "Ready" : "Missing"}</span></div>)}
  </CardContent></Card>;
}

function AdminForm({ children, onSubmit, title }: { children: React.ReactNode; onSubmit: (event: FormEvent<HTMLFormElement>) => void; title: string }) {
  return <Card><CardHeader><CardTitle>{title}</CardTitle></CardHeader><CardContent><form className="flex flex-col gap-3" onSubmit={onSubmit}>{children}<Button type="submit">Save</Button></form></CardContent></Card>;
}

export function parseClerkMemberships(memberships: unknown) {
  const roster = { teachers: [] as ClerkPerson[], students: [] as ClerkStudent[] };
  if (!Array.isArray(memberships)) return roster;
  for (const membership of memberships) {
    const item = asRecord(membership);
    const role = stringValue(item?.role);
    if (!role) continue;

    const user = asRecord(item?.publicUserData) ?? asRecord(item?.public_user_data) ?? asRecord(item?.user) ?? item;
    const metadata = asRecord(user?.publicMetadata) ?? asRecord(user?.public_metadata) ?? {};
    const clerkUserId = stringValue(user?.userId) ?? stringValue(user?.id);
    if (!clerkUserId) continue;

    const email = stringValue(user?.identifier) ?? stringValue(user?.emailAddress) ?? stringValue(user?.email) ?? `${clerkUserId}@unknown.invalid`;
    const firstName = stringValue(user?.firstName);
    const lastName = stringValue(user?.lastName);
    const fullName = [firstName, lastName].filter(Boolean).join(" ");
    const displayName = stringValue(metadata.name) ?? stringValue(fullName) ?? email;
    const rosterRole = stringValue(metadata.role)?.toLowerCase() ?? role.toLowerCase();
    if (rosterRole === "teacher" || rosterRole === "org:teacher") {
      roster.teachers.push({ clerkUserId, displayName, email });
      continue;
    }
    // Clerk's default org:member role is Hallio's student role unless metadata opts into teacher.
    if (rosterRole !== "student" && rosterRole !== "org:student" && rosterRole !== "member" && rosterRole !== "org:member") continue;
    const schoolStudentId = stringValue(metadata.schoolStudentId) ?? stringValue(metadata.studentId) ?? clerkUserId;
    const grade = stringValue(metadata.grade) ?? "Unknown";
    roster.students.push({ clerkUserId, displayName, email, grade, schoolStudentId });
  }
  return roster;
}

function DirectoryPanel({ dashboard }: { dashboard: Dashboard }) {
  return <Card><CardHeader><CardTitle>Directory</CardTitle><CardDescription>Visible school records for your role.</CardDescription></CardHeader><CardContent className="grid gap-4 lg:grid-cols-3">
    <DirectoryList empty="No students yet." items={dashboard.students.map((student) => ({
      id: student._id,
      title: student.displayName,
      meta: `${student.schoolStudentId} · Grade ${student.grade}`
    }))} title={`Students (${dashboard.students.length})`} />
    <DirectoryList empty="No destinations yet." items={dashboard.destinations.map((destination) => ({
      id: destination._id,
      title: destination.name,
      meta: destination.ownerClerkUserId ? "Teacher destination" : "School-wide"
    }))} title={`Destinations (${dashboard.destinations.length})`} />
    <DirectoryList empty="No classes yet." items={dashboard.classes.map((item) => ({
      id: item._id,
      title: item.name,
      meta: `${item.room} · ${classTimeLabel(item)} · ${dashboard.enrollments.filter((enrollment) => enrollment.classId === item._id).length} students`
    }))} title={`Classes (${dashboard.classes.length})`} />
  </CardContent></Card>;
}

function DirectoryList({ empty, items, title }: { empty: string; items: Array<{ id: string; title: string; meta: string }>; title: string }) {
  return <section className="flex min-h-56 flex-col gap-2 rounded-sm border p-3"><h3 className="text-sm font-medium">{title}</h3>
    <div className="flex max-h-72 flex-col overflow-y-auto border-t">
      {items.length === 0 ? <p className="py-3 text-sm text-muted-foreground">{empty}</p> : items.map((item) => <div className="border-b py-2" key={item.id}>
        <p className="text-sm font-medium">{item.title}</p><p className="text-xs text-muted-foreground">{item.meta}</p>
      </div>)}
    </div>
  </section>;
}

function PassSuccess({ checkoutUrl, code, onDone, pass }: { checkoutUrl: string; code: string; onDone: () => void; pass: Dashboard["passes"][number] }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return <main className="min-h-svh bg-background p-4 md:p-8"><div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[340px_1fr]">
    <section className="flex flex-col justify-between border-y py-6"><div><p className="text-xs font-medium uppercase text-primary">Pass issued</p><h1 className="mt-2 text-3xl font-normal">{pass.studentName} is ready.</h1><p className="mt-2 text-sm text-muted-foreground">Scan the QR code or enter {code} to check out.</p></div><Button className="mt-8 w-fit" onClick={onDone}>Return to dashboard</Button></section>
    <div className="min-h-[620px] overflow-hidden rounded-sm border"><HallPassPreview checkoutUrl={checkoutUrl} displayCode={code} now={now} pass={{ ...pass, id: pass._id }} /></div>
  </div></main>;
}

function SelectSchool() { return <main className="grid min-h-svh place-items-center"><Card><CardHeader><CardTitle>Select a school</CardTitle></CardHeader><CardContent><OrganizationSwitcher hidePersonal /></CardContent></Card></main>; }
function LoadingWorkspace() { return <main className="grid min-h-svh place-items-center text-sm text-muted-foreground">Loading school workspace…</main>; }
function errorMessage(error: unknown, fallback = "Unable to save.") { return error instanceof Error ? error.message : fallback; }
function asRecord(value: unknown): Record<string, unknown> | undefined { return value && typeof value === "object" ? value as Record<string, unknown> : undefined; }
function stringValue(value: unknown): string | undefined { return typeof value === "string" && value.trim() ? value.trim() : undefined; }
function isClassActiveNow(item: Dashboard["classes"][number]) { const now = new Date(); const minutes = now.getHours() * 60 + now.getMinutes(); return item.weekdays.includes(now.getDay()) && item.startMinutes <= minutes && item.endMinutes > minutes; }
function classEndLabel(item: Dashboard["classes"][number]) { const now = new Date(); const remaining = Math.max(0, item.endMinutes - now.getHours() * 60 - now.getMinutes()); const end = new Date(); end.setHours(Math.floor(item.endMinutes / 60), item.endMinutes % 60, 0, 0); return `${end.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} · ${remaining} min`; }
function classTimeLabel(item: Dashboard["classes"][number]) { return `${formatTime(minutesToTimeValue(item.startMinutes))}-${formatTime(minutesToTimeValue(item.endMinutes))}`; }
function SingleCombobox({ empty, label, onChange, options, placeholder, value }: { empty: string; label: string; onChange: (value: string) => void; options: string[][]; placeholder: string; value: string }) {
  const text = options.find(([id]) => id === value)?.[1] ?? "";
  return <div className="flex flex-col gap-2"><Label>{label}</Label><Combobox items={options.map(([id]) => id)} value={value || null} onValueChange={(next) => onChange(next ?? "")}>
    <ComboboxInput className="w-full" placeholder={text || placeholder} />
    <ComboboxContent className="rounded-sm"><ComboboxEmpty>{empty}</ComboboxEmpty><ComboboxList>{(id) => <ComboboxItem key={id} value={id}>{options.find(([key]) => key === id)?.[1] ?? id}</ComboboxItem>}</ComboboxList></ComboboxContent>
  </Combobox></div>;
}
function StudentCombobox({ onChange, students, value }: { onChange: (value: string[]) => void; students: string[][]; value: string[] }) {
  const allIds = students.map(([id]) => id);
  const allSelected = allIds.length > 0 && value.length === allIds.length;
  const label = (id: string) => students.find(([key]) => key === id)?.[1] ?? id;
  return <div className="flex flex-col gap-2"><Label>Students</Label><Combobox items={["__all__", ...allIds]} multiple value={value} onValueChange={(next) => {
    const values = next ?? [];
    onChange(values.includes("__all__") ? allIds : values.filter((id) => id !== "__all__"));
  }}>
    <ComboboxChips className="rounded-sm">
      <ComboboxValue>{allSelected ? <ComboboxChip showRemove={false}>All students</ComboboxChip> : value.map((id) => <ComboboxChip key={id}>{label(id)}</ComboboxChip>)}</ComboboxValue>
      <ComboboxChipsInput placeholder={students.length ? "Select students" : "No students yet"} />
    </ComboboxChips>
    <ComboboxContent className="rounded-sm"><ComboboxEmpty>No students found.</ComboboxEmpty><ComboboxList>{(id) => <ComboboxItem key={id} value={id}>{id === "__all__" ? "All students" : label(id)}</ComboboxItem>}</ComboboxList></ComboboxContent>
  </Combobox></div>;
}
function WeekdayPicker({ onChange, value }: { onChange: (value: number[]) => void; value: number[] }) {
  return <fieldset className="flex flex-wrap gap-3 text-xs"><legend className="sr-only">Weekdays</legend>{weekdayOptions.map(([day, label]) => <label className="flex items-center gap-1.5" key={day}>
    <Checkbox checked={value.includes(day)} onCheckedChange={(checked) => onChange(checked === true ? [...value, day] : value.filter((item) => item !== day))} />{label}
  </label>)}</fieldset>;
}
function TimeCombobox({ label, onChange, value }: { label: string; onChange: (value: string) => void; value: string }) {
  return <div className="flex flex-col gap-2"><Label>{label}</Label><Combobox items={timeOptions} value={value} onValueChange={(next) => next && onChange(next)}>
    <ComboboxInput className="w-full" placeholder={label} />
    <ComboboxContent className="rounded-sm"><ComboboxEmpty>No time found.</ComboboxEmpty><ComboboxList>{(item) => <ComboboxItem key={item} value={item}>{formatTime(item)}</ComboboxItem>}</ComboboxList></ComboboxContent>
  </Combobox></div>;
}
function minutesToTimeValue(minutes: number) { return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`; }
function timeValueToMinutes(value: string) { const [hours, minutes] = value.split(":").map(Number); return hours * 60 + minutes; }
function formatTime(value: string) { const date = new Date(); const [hours, minutes] = value.split(":").map(Number); date.setHours(hours, minutes, 0, 0); return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); }
