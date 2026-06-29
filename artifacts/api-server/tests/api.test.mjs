/**
 * TaskFlow Solutions — Integration & Socket.IO Test Suite (PostgreSQL-backed)
 *
 * Covers: health, users CRUD, tasks CRUD, priority, filters,
 *         assignment, status updates, delete, and Socket.IO events.
 *
 * A timestamped RUN_ID ensures fresh unique records on every run.
 */

import { io as socketIo } from "socket.io-client";

const BASE        = "http://localhost:80/api";
// Socket.IO must connect directly to the server port — the dev proxy at :80
// routes /api/* HTTP requests but does NOT forward the /socket.io/ handshake.
const SERVER_PORT = process.env.PORT ?? 8080;
const SOCKET_BASE = `http://localhost:${SERVER_PORT}`;
const RUN_ID      = Date.now();

let passed = 0;
let failed = 0;

async function req(method, path, body) {
  const opts = { method, headers: { "Content-Type": "application/json" } };
  if (body !== undefined) opts.body = JSON.stringify(body);
  const res  = await fetch(`${BASE}${path}`, opts);
  const json = await res.json().catch(() => null);
  return { status: res.status, body: json };
}

function assert(label, condition, detail = "") {
  if (condition) {
    console.log(`  ✓ ${label}`);
    passed++;
  } else {
    console.error(`  ✗ ${label}${detail ? ` — ${detail}` : ""}`);
    failed++;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Health
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n─── Health ───");

{
  const r = await req("GET", "/health");
  assert("GET /health → 200",           r.status === 200);
  assert("GET /health status ok",       r.body?.status === "ok");
  assert("GET /health has uptime",      typeof r.body?.uptime === "number");
  assert("GET /health has timestamp",   typeof r.body?.timestamp === "string");
}
{
  const r = await req("GET", "/healthz");
  assert("GET /healthz → 200 (legacy)", r.status === 200);
  assert("GET /healthz status ok",      r.body?.status === "ok");
}

// ─────────────────────────────────────────────────────────────────────────────
// Swagger docs endpoint
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n─── Swagger UI ───");

{
  const res = await fetch("http://localhost:80/api/docs/");
  assert("GET /api/docs/ → 200",         res.status === 200);
  const html = await res.text();
  assert("Swagger UI HTML served",       html.includes("swagger-ui"));
  assert("Swagger title present",        html.includes("TaskFlow"));
}

// ─────────────────────────────────────────────────────────────────────────────
// Users — registration (PostgreSQL-backed)
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n─── Users: registration ───");

const EMAIL_ALICE = `alice_${RUN_ID}@test.com`;
const EMAIL_BOB   = `bob_${RUN_ID}@test.com`;

{
  const r = await req("GET", "/users");
  assert("GET /users → 200",            r.status === 200);
  assert("GET /users data is array",    Array.isArray(r.body?.data));
  assert("GET /users has total count",  typeof r.body?.total === "number");
}

// Validation
{
  const r = await req("POST", "/users", {});
  assert("POST /users empty body → 400",        r.status === 400);
  assert("error mentions name",                 r.body?.error?.includes("name"));
}
{
  const r = await req("POST", "/users", { name: "Alice" });
  assert("POST /users missing email → 400",     r.status === 400);
}
{
  const r = await req("POST", "/users", { name: "   ", email: EMAIL_ALICE });
  assert("POST /users whitespace name → 400",   r.status === 400);
}
{
  const r = await req("POST", "/users", { name: "Alice", email: "not-an-email" });
  assert("POST /users malformed email → 400",   r.status === 400);
}
{
  const r = await req("POST", "/users", { name: "Alice", email: "@bad" });
  assert("POST /users @ only email → 400",      r.status === 400);
}

let alice, bob;

{
  const r = await req("POST", "/users", { name: "Alice Test", email: EMAIL_ALICE });
  assert("POST /users Alice → 201",             r.status === 201);
  assert("Alice has numeric id",                typeof r.body?.data?.id === "number");
  assert("Alice name correct",                  r.body?.data?.name === "Alice Test");
  assert("Alice email normalised lowercase",    r.body?.data?.email === EMAIL_ALICE);
  assert("Alice has createdAt ISO string",      typeof r.body?.data?.createdAt === "string");
  assert("message says registered",             r.body?.message?.includes("successfully"));
  alice = r.body?.data;
}
{
  const r = await req("POST", "/users", { name: "Bob Test", email: EMAIL_BOB });
  assert("POST /users Bob → 201",               r.status === 201);
  bob = r.body?.data;
}

// Duplicate — case-insensitive
{
  const r = await req("POST", "/users", { name: "Alice2", email: EMAIL_ALICE.toUpperCase() });
  assert("POST /users duplicate email → 409",   r.status === 409);
  assert("409 error mentions already exists",   r.body?.error?.includes("already exists"));
}

{
  const r = await req("GET", "/users");
  assert("GET /users lists Alice", r.body?.data?.some((u) => u.id === alice.id));
  assert("GET /users lists Bob",   r.body?.data?.some((u) => u.id === bob.id));
}

// ─────────────────────────────────────────────────────────────────────────────
// Tasks — CRUD with priority (PostgreSQL-backed)
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n─── Tasks: CRUD + priority ───");

let task1, task2, task3;

{
  const r = await req("GET", "/tasks");
  assert("GET /tasks → 200",            r.status === 200);
  assert("GET /tasks data is array",    Array.isArray(r.body?.data));
  assert("GET /tasks has total",        typeof r.body?.total === "number");
}

// Validation — title / description
{
  const r = await req("POST", "/tasks", { title: "", description: "x" });
  assert("POST /tasks empty title → 400", r.status === 400);
}
{
  const r = await req("POST", "/tasks", { title: "T", description: 123 });
  assert("POST /tasks numeric description → 400", r.status === 400);
}
{
  const r = await req("POST", "/tasks", {});
  assert("POST /tasks empty body → 400", r.status === 400);
  assert("requiredFields includes title", r.body?.requiredFields?.includes("title"));
}

// Validation — status
{
  const r = await req("POST", "/tasks", { title: "T", description: "d", status: "flying" });
  assert("POST /tasks invalid status → 400",     r.status === 400);
  assert("allowedValues returned for status",    Array.isArray(r.body?.allowedValues));
  assert("status allowedValues is 4 items",      r.body?.allowedValues?.length === 4);
}

// Validation — priority
{
  const r = await req("POST", "/tasks", { title: "T", description: "d", priority: "urgent" });
  assert("POST /tasks invalid priority → 400",        r.status === 400);
  assert("allowedValues returned for priority",       Array.isArray(r.body?.allowedValues));
  assert("priority allowedValues correct",
    JSON.stringify(r.body?.allowedValues) === JSON.stringify(["baja","media","alta"]));
}

// Create — default status + default priority
{
  const r = await req("POST", "/tasks", {
    title: `Auth module [${RUN_ID}]`,
    description: "Build JWT authentication",
  });
  assert("POST /tasks → 201",                     r.status === 201);
  assert("task has numeric id",                   typeof r.body?.data?.id === "number");
  assert("task status defaults to pendiente",     r.body?.data?.status === "pendiente");
  assert("task priority defaults to media",       r.body?.data?.priority === "media");
  assert("task assignedUserId is null",           r.body?.data?.assignedUserId === null);
  assert("task assignedTo is null",               r.body?.data?.assignedTo === null);
  assert("task has createdAt",   typeof r.body?.data?.createdAt === "string");
  assert("task has updatedAt",   typeof r.body?.data?.updatedAt === "string");
  assert("message says created", r.body?.message?.includes("successfully"));
  task1 = r.body?.data;
}

// Create — explicit priority alta
{
  const r = await req("POST", "/tasks", {
    title: `Dashboard design [${RUN_ID}]`,
    description: "Wireframes for main dashboard",
    status: "en_progreso",
    priority: "alta",
  });
  assert("POST /tasks alta priority → 201",    r.status === 201);
  assert("task priority is alta",              r.body?.data?.priority === "alta");
  assert("task status is en_progreso",         r.body?.data?.status === "en_progreso");
  task2 = r.body?.data;
}

// Create — priority baja
{
  const r = await req("POST", "/tasks", {
    title: `Update docs [${RUN_ID}]`,
    description: "Refresh API documentation",
    priority: "baja",
    status: "pendiente",
  });
  assert("POST /tasks baja priority → 201",   r.status === 201);
  assert("task priority is baja",             r.body?.data?.priority === "baja");
  task3 = r.body?.data;
}

// Read
{
  const r = await req("GET", `/tasks/${task1.id}`);
  assert("GET /tasks/:id → 200",             r.status === 200);
  assert("GET returns correct task",         r.body?.data?.id === task1.id);
  assert("GET task has priority field",      typeof r.body?.data?.priority === "string");
  assert("GET task has updatedAt field",     typeof r.body?.data?.updatedAt === "string");
  assert("GET task has all schema fields",
    ["id","title","description","priority","status","assignedUserId","assignedTo","createdAt","updatedAt"]
      .every(f => f in r.body.data));
}
{
  const r = await req("GET", "/tasks/999999");
  assert("GET /tasks/999999 → 404", r.status === 404);
  assert("404 error message present", typeof r.body?.error === "string");
}

// PUT — requires all fields including priority
{
  const r = await req("PUT", `/tasks/${task1.id}`, {
    title: `Auth module v2 [${RUN_ID}]`,
    description: "Updated auth description",
    status: "en_progreso",
    priority: "alta",
  });
  assert("PUT /tasks/:id → 200",            r.status === 200);
  assert("PUT title updated",               r.body?.data?.title === `Auth module v2 [${RUN_ID}]`);
  assert("PUT status updated",              r.body?.data?.status === "en_progreso");
  assert("PUT priority updated",            r.body?.data?.priority === "alta");
  assert("PUT clears assignedUserId",       r.body?.data?.assignedUserId === null);
  assert("PUT updatedAt is present",        typeof r.body?.data?.updatedAt === "string");
}
{
  const r = await req("PUT", `/tasks/${task1.id}`, { title: "x", description: "y", status: "pendiente" });
  assert("PUT missing priority → 400",       r.status === 400);
  assert("PUT error has requiredFields",     Array.isArray(r.body?.requiredFields));
}
{
  const r = await req("PUT", `/tasks/${task1.id}`, { title: "x", description: "y", status: "pendiente", priority: "invalid" });
  assert("PUT invalid priority → 400",       r.status === 400);
}
{
  const r = await req("PUT", "/tasks/999999", { title: "x", description: "y", status: "pendiente", priority: "baja" });
  assert("PUT non-existent → 404",           r.status === 404);
}

// ─────────────────────────────────────────────────────────────────────────────
// Tasks — Filters (status, priority, assignedUserId)
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n─── Tasks: filters ───");

{
  const r = await req("GET", "/tasks?status=en_progreso");
  assert("GET ?status=en_progreso → 200",          r.status === 200);
  assert("status filter: all match",               r.body?.data?.every((t) => t.status === "en_progreso"));
  assert("status filter: includes task2",          r.body?.data?.some((t) => t.id === task2.id));
}
{
  const r = await req("GET", "/tasks?status=pendiente");
  assert("GET ?status=pendiente → 200",            r.status === 200);
  assert("status pendiente filter: all match",     r.body?.data?.every((t) => t.status === "pendiente"));
}
{
  const r = await req("GET", "/tasks?priority=alta");
  assert("GET ?priority=alta → 200",               r.status === 200);
  assert("priority alta filter: all match",        r.body?.data?.every((t) => t.priority === "alta"));
  assert("priority alta: includes task2",          r.body?.data?.some((t) => t.id === task2.id));
}
{
  const r = await req("GET", "/tasks?priority=baja");
  assert("GET ?priority=baja → 200",               r.status === 200);
  assert("priority baja filter: all match",        r.body?.data?.every((t) => t.priority === "baja"));
  assert("priority baja: includes task3",          r.body?.data?.some((t) => t.id === task3.id));
}
{
  const r = await req("GET", "/tasks?priority=media");
  assert("GET ?priority=media → 200",              r.status === 200);
  assert("priority media: all match",              r.body?.data?.every((t) => t.priority === "media"));
}
// Invalid filters
{
  const r = await req("GET", "/tasks?status=badstatus");
  assert("GET ?status=invalid → 400",              r.status === 400);
}
{
  const r = await req("GET", "/tasks?priority=urgent");
  assert("GET ?priority=invalid → 400",            r.status === 400);
}
{
  const r = await req("GET", "/tasks?assignedUserId=abc");
  assert("GET ?assignedUserId=abc → 400",          r.status === 400);
}
// Combined filters
{
  const r = await req("GET", "/tasks?status=en_progreso&priority=alta");
  assert("GET ?status+priority combined → 200",    r.status === 200);
  assert("combined: all match both criteria",
    r.body?.data?.every((t) => t.status === "en_progreso" && t.priority === "alta"));
}

// ─────────────────────────────────────────────────────────────────────────────
// Tasks — assignment via userId (PostgreSQL-backed)
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n─── Tasks: assignment ───");

{
  const r = await req("PATCH", "/tasks/999999/assign", { userId: String(alice.id) });
  assert("PATCH /assign non-existent task → 404",  r.status === 404);
}
{
  const r = await req("PATCH", `/tasks/${task1.id}/assign`, {});
  assert("PATCH /assign missing userId → 400",     r.status === 400);
  assert("error mentions userId",                  r.body?.error?.includes("userId"));
}
{
  const r = await req("PATCH", `/tasks/${task1.id}/assign`, { userId: 42 });
  assert("PATCH /assign numeric userId → 400",     r.status === 400);
}
{
  const r = await req("PATCH", `/tasks/${task1.id}/assign`, { userId: "  " });
  assert("PATCH /assign whitespace userId → 400",  r.status === 400);
}
{
  const r = await req("PATCH", `/tasks/${task1.id}/assign`, { userId: "999999" });
  assert("PATCH /assign non-existent user → 404",  r.status === 404);
}
// Valid assignment — Alice
{
  const r = await req("PATCH", `/tasks/${task1.id}/assign`, { userId: String(alice.id) });
  assert("PATCH /assign valid Alice → 200",        r.status === 200);
  assert("assignedUserId = Alice id",              r.body?.data?.assignedUserId === alice.id);
  assert("assignedTo = Alice name",                r.body?.data?.assignedTo === "Alice Test");
  assert("message confirms assignment",            r.body?.message?.includes("Alice Test"));
}
// Filter by assignedUserId
{
  const r = await req("GET", `/tasks?assignedUserId=${alice.id}`);
  assert("GET ?assignedUserId filter → 200",       r.status === 200);
  assert("assignedUserId filter: all match",       r.body?.data?.every((t) => t.assignedUserId === alice.id));
  assert("assignedUserId filter: includes task1",  r.body?.data?.some((t) => t.id === task1.id));
}
// Combined: assignedUserId + status
{
  const r = await req("GET", `/tasks?assignedUserId=${alice.id}&status=en_progreso`);
  assert("GET ?assignedUserId+status combined → 200", r.status === 200);
  assert("combined: all match both criteria",
    r.body?.data?.every((t) => t.assignedUserId === alice.id && t.status === "en_progreso"));
}
// Reassign to Bob
{
  const r = await req("PATCH", `/tasks/${task1.id}/assign`, { userId: String(bob.id) });
  assert("PATCH /assign reassign to Bob → 200",   r.status === 200);
  assert("assignedUserId updated to Bob",         r.body?.data?.assignedUserId === bob.id);
  assert("assignedTo updated to Bob name",        r.body?.data?.assignedTo === "Bob Test");
}
// Unassign (null)
{
  const r = await req("PATCH", `/tasks/${task1.id}/assign`, { userId: null });
  assert("PATCH /assign null unassigns → 200",         r.status === 200);
  assert("assignedUserId is null after unassign",      r.body?.data?.assignedUserId === null);
  assert("assignedTo is null after unassign",          r.body?.data?.assignedTo === null);
  assert("message says unassigned",                    r.body?.message?.includes("unassigned"));
}

// ─────────────────────────────────────────────────────────────────────────────
// Tasks — status updates (PostgreSQL-backed)
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n─── Tasks: status ───");

{
  const r = await req("PATCH", "/tasks/999999/status", { status: "completada" });
  assert("PATCH /status non-existent → 404",       r.status === 404);
}
{
  const r = await req("PATCH", `/tasks/${task2.id}/status`, {});
  assert("PATCH /status missing field → 400",      r.status === 400);
}
{
  const r = await req("PATCH", `/tasks/${task2.id}/status`, { status: null });
  assert("PATCH /status null field → 400",         r.status === 400);
}
{
  const r = await req("PATCH", `/tasks/${task2.id}/status`, { status: "done" });
  assert("PATCH /status invalid value → 400",      r.status === 400);
  assert("allowedValues returned",                 Array.isArray(r.body?.allowedValues));
  assert("allowedValues has 4 entries",            r.body?.allowedValues?.length === 4);
}
{
  const r = await req("PATCH", `/tasks/${task2.id}/status`, { status: "completada" });
  assert("PATCH /status valid → 200",              r.status === 200);
  assert("status updated to completada",           r.body?.data?.status === "completada");
  assert("priority preserved after status update", typeof r.body?.data?.priority === "string");
  assert("updatedAt present",                      typeof r.body?.data?.updatedAt === "string");
}
// All four statuses cycle on task3
for (const s of ["pendiente", "en_progreso", "cancelada", "completada"]) {
  const r = await req("PATCH", `/tasks/${task3.id}/status`, { status: s });
  assert(`PATCH /status → ${s}`, r.status === 200 && r.body?.data?.status === s);
}

// ─────────────────────────────────────────────────────────────────────────────
// Tasks — delete (PostgreSQL-backed)
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n─── Tasks: delete ───");

{
  const r = await req("DELETE", "/tasks/999999");
  assert("DELETE non-existent → 404",              r.status === 404);
}
{
  const r = await req("DELETE", `/tasks/${task3.id}`);
  assert("DELETE /tasks/:id → 200",                r.status === 200);
  assert("deleted task id matches",                r.body?.data?.id === task3.id);
  assert("delete message says deleted",            r.body?.message?.includes("deleted"));
}
{
  const r = await req("GET", `/tasks/${task3.id}`);
  assert("GET deleted task → 404 (gone from DB)",  r.status === 404);
}

// ─────────────────────────────────────────────────────────────────────────────
// PostgreSQL persistence proof
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n─── PostgreSQL persistence ───");

{
  // Create a task, restart-simulate by re-fetching it via GET — data persists.
  const create = await req("POST", "/tasks", {
    title: `Persistence check [${RUN_ID}]`,
    description: "Verifies DB storage survives a round-trip",
    priority: "alta",
    status: "pendiente",
  });
  const id = create.body?.data?.id;
  const get = await req("GET", `/tasks/${id}`);
  assert("DB round-trip: GET returns same id",      get.body?.data?.id === id);
  assert("DB round-trip: title persisted",          get.body?.data?.title === `Persistence check [${RUN_ID}]`);
  assert("DB round-trip: priority persisted",       get.body?.data?.priority === "alta");
  assert("DB round-trip: status persisted",         get.body?.data?.status === "pendiente");
  assert("DB round-trip: updatedAt is string",      typeof get.body?.data?.updatedAt === "string");
  // cleanup
  await req("DELETE", `/tasks/${id}`);
}

{
  // task2 was created in this run with priority=alta — verify it's findable via filter
  // (proves that data written via POST is immediately queryable from the DB)
  const r = await req("GET", "/tasks?priority=alta");
  assert("GET ?priority=alta returns 200",                       r.status === 200);
  assert("Tasks from this run are findable by priority filter",  r.body?.data?.some((t) => t.id === task2.id));
  assert("All filtered results have priority=alta",              r.body?.data?.every((t) => t.priority === "alta"));
}

// ─────────────────────────────────────────────────────────────────────────────
// Socket.IO — real-time events
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n─── Socket.IO: real-time events ───");

/** Wait for a named Socket.IO event, reject after timeoutMs. */
function waitForEvent(socket, eventName, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Timeout waiting for '${eventName}'`)),
      timeoutMs,
    );
    socket.once(eventName, (payload) => { clearTimeout(timer); resolve(payload); });
  });
}

const socket = socketIo(SOCKET_BASE, {
  transports: ["websocket", "polling"],
  reconnection: false,
});

await new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error("Socket.IO connect timeout")), 5000);
  socket.on("connect",       () => { clearTimeout(t); resolve(); });
  socket.on("connect_error", (err) => { clearTimeout(t); reject(err); });
});

assert("Socket.IO connected", socket.connected);
assert("Socket.IO has id",    typeof socket.id === "string");

let socketTaskId;

// taskCreated
{
  const eventP = waitForEvent(socket, "taskCreated");
  const r = await req("POST", "/tasks", {
    title: `SocketIO test task [${RUN_ID}]`,
    description: "Verifies Socket.IO events",
    priority: "alta",
  });
  socketTaskId = r.body?.data?.id;
  const event = await eventP.catch(() => null);
  assert("taskCreated event received",             event !== null);
  assert("taskCreated payload id matches",         event?.id === socketTaskId);
  assert("taskCreated payload priority is alta",   event?.priority === "alta");
  assert("taskCreated payload status pendiente",   event?.status === "pendiente");
}

// taskUpdated
{
  const eventP = waitForEvent(socket, "taskUpdated");
  await req("PUT", `/tasks/${socketTaskId}`, {
    title: `SocketIO test task v2 [${RUN_ID}]`,
    description: "Updated",
    status: "en_progreso",
    priority: "media",
  });
  const event = await eventP.catch(() => null);
  assert("taskUpdated event received",              event !== null);
  assert("taskUpdated payload status en_progreso",  event?.status === "en_progreso");
  assert("taskUpdated payload priority media",      event?.priority === "media");
}

// taskAssigned
{
  const eventP = waitForEvent(socket, "taskAssigned");
  await req("PATCH", `/tasks/${socketTaskId}/assign`, { userId: String(alice.id) });
  const event = await eventP.catch(() => null);
  assert("taskAssigned event received",             event !== null);
  assert("taskAssigned assignedUserId = alice",     event?.assignedUserId === alice.id);
  assert("taskAssigned assignedTo = Alice Test",    event?.assignedTo === "Alice Test");
}

// taskStatusUpdated
{
  const eventP = waitForEvent(socket, "taskStatusUpdated");
  await req("PATCH", `/tasks/${socketTaskId}/status`, { status: "completada" });
  const event = await eventP.catch(() => null);
  assert("taskStatusUpdated event received",        event !== null);
  assert("taskStatusUpdated status completada",     event?.status === "completada");
  assert("taskStatusUpdated id matches",            event?.id === socketTaskId);
}

// taskDeleted
{
  const eventP = waitForEvent(socket, "taskDeleted");
  await req("DELETE", `/tasks/${socketTaskId}`);
  const event = await eventP.catch(() => null);
  assert("taskDeleted event received",              event !== null);
  assert("taskDeleted payload.id matches",          event?.id === socketTaskId);
  assert("taskDeleted payload.task has title",      typeof event?.task?.title === "string");
}

socket.disconnect();
assert("Socket.IO disconnected cleanly",            !socket.connected);

// Cleanup tasks created earlier in this run
await req("DELETE", `/tasks/${task1.id}`);
await req("DELETE", `/tasks/${task2.id}`);

// ─────────────────────────────────────────────────────────────────────────────
// Summary
// ─────────────────────────────────────────────────────────────────────────────
console.log(`\n${"─".repeat(50)}`);
console.log(`Results: ${passed} passed, ${failed} failed`);

if (failed > 0) process.exit(1);
