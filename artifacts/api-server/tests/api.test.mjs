/**
 * TaskFlow Solutions — Integration Test Suite (PostgreSQL-backed)
 * Runs against a live server at http://localhost:80/api
 *
 * Uses a timestamped RUN_ID so each run creates fresh, unique records
 * in the database without clashing with previous runs.
 */

const BASE    = "http://localhost:80/api";
const RUN_ID  = Date.now();

let passed = 0;
let failed = 0;

async function req(method, path, body) {
  const opts = { method, headers: { "Content-Type": "application/json" } };
  if (body !== undefined) opts.body = JSON.stringify(body);
  const res = await fetch(`${BASE}${path}`, opts);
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
  assert("GET /health → 200", r.status === 200);
  assert("GET /health status ok", r.body?.status === "ok");
  assert("GET /health has uptime", typeof r.body?.uptime === "number");
}

{
  const r = await req("GET", "/healthz");
  assert("GET /healthz → 200 (legacy alias)", r.status === 200);
}

// ─────────────────────────────────────────────────────────────────────────────
// Users — registration (DB-backed)
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n─── Users: registration ───");

const EMAIL_ALICE = `alice_${RUN_ID}@test.com`;
const EMAIL_BOB   = `bob_${RUN_ID}@test.com`;

{
  const r = await req("GET", "/users");
  assert("GET /users → 200", r.status === 200);
  assert("GET /users returns data array", Array.isArray(r.body?.data));
}

// Validation
{
  const r = await req("POST", "/users", {});
  assert("POST /users empty body → 400", r.status === 400);
  assert("error mentions name", r.body?.error?.includes("name"));
}
{
  const r = await req("POST", "/users", { name: "Alice" });
  assert("POST /users missing email → 400", r.status === 400);
}
{
  const r = await req("POST", "/users", { name: "   ", email: EMAIL_ALICE });
  assert("POST /users whitespace name → 400", r.status === 400);
}
{
  const r = await req("POST", "/users", { name: "Alice", email: "not-an-email" });
  assert("POST /users malformed email → 400", r.status === 400);
}

let alice, bob;

{
  const r = await req("POST", "/users", { name: "Alice Test", email: EMAIL_ALICE });
  assert("POST /users Alice → 201", r.status === 201);
  assert("Alice has numeric id", typeof r.body?.data?.id === "number");
  assert("Alice name preserved", r.body?.data?.name === "Alice Test");
  assert("Alice email normalised lowercase", r.body?.data?.email === EMAIL_ALICE);
  assert("Alice has createdAt ISO string", typeof r.body?.data?.createdAt === "string");
  assert("message says registered", r.body?.message?.includes("successfully"));
  alice = r.body?.data;
}

{
  const r = await req("POST", "/users", { name: "Bob Test", email: EMAIL_BOB });
  assert("POST /users Bob → 201", r.status === 201);
  bob = r.body?.data;
}

// Duplicate email — case-insensitive
{
  const r = await req("POST", "/users", { name: "Alice2", email: EMAIL_ALICE.toUpperCase() });
  assert("POST /users duplicate email → 409", r.status === 409);
  assert("409 error mentions already exists", r.body?.error?.includes("already exists"));
}

{
  const r = await req("GET", "/users");
  assert("GET /users lists includes Alice", r.body?.data?.some((u) => u.id === alice.id));
  assert("GET /users lists includes Bob",   r.body?.data?.some((u) => u.id === bob.id));
}

// ─────────────────────────────────────────────────────────────────────────────
// Tasks — CRUD with priority (DB-backed)
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n─── Tasks: CRUD + priority ───");

let task1, task2, task3;

{
  const r = await req("GET", "/tasks");
  assert("GET /tasks → 200", r.status === 200);
  assert("GET /tasks data is array", Array.isArray(r.body?.data));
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

// Validation — status
{
  const r = await req("POST", "/tasks", { title: "T", description: "d", status: "flying" });
  assert("POST /tasks invalid status → 400", r.status === 400);
  assert("allowedValues returned for status", Array.isArray(r.body?.allowedValues));
}

// Validation — priority
{
  const r = await req("POST", "/tasks", { title: "T", description: "d", priority: "urgent" });
  assert("POST /tasks invalid priority → 400", r.status === 400);
  assert("allowedValues returned for priority", Array.isArray(r.body?.allowedValues));
  assert("priority allowedValues correct", JSON.stringify(r.body?.allowedValues) === JSON.stringify(["baja","media","alta"]));
}

// Create — default status + default priority
{
  const r = await req("POST", "/tasks", {
    title: `Auth module [${RUN_ID}]`,
    description: "Build JWT authentication",
  });
  assert("POST /tasks → 201", r.status === 201);
  assert("task has numeric id", typeof r.body?.data?.id === "number");
  assert("task status defaults to pendiente", r.body?.data?.status === "pendiente");
  assert("task priority defaults to media",   r.body?.data?.priority === "media");
  assert("task assignedUserId is null",        r.body?.data?.assignedUserId === null);
  assert("task has createdAt",  typeof r.body?.data?.createdAt === "string");
  assert("task has updatedAt",  typeof r.body?.data?.updatedAt === "string");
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
  assert("POST /tasks with alta priority → 201", r.status === 201);
  assert("task priority is alta",          r.body?.data?.priority === "alta");
  assert("task status is en_progreso",     r.body?.data?.status === "en_progreso");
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
  assert("POST /tasks with baja priority → 201", r.status === 201);
  assert("task priority is baja", r.body?.data?.priority === "baja");
  task3 = r.body?.data;
}

// Read
{
  const r = await req("GET", `/tasks/${task1.id}`);
  assert("GET /tasks/:id → 200", r.status === 200);
  assert("GET returns correct task", r.body?.data?.id === task1.id);
  assert("GET task has priority field", typeof r.body?.data?.priority === "string");
  assert("GET task has updatedAt field", typeof r.body?.data?.updatedAt === "string");
}

{
  const r = await req("GET", "/tasks/999999");
  assert("GET /tasks/999999 → 404", r.status === 404);
}

// PUT — requires priority
{
  const r = await req("PUT", `/tasks/${task1.id}`, {
    title: `Auth module v2 [${RUN_ID}]`,
    description: "Updated auth description",
    status: "en_progreso",
    priority: "alta",
  });
  assert("PUT /tasks/:id → 200", r.status === 200);
  assert("PUT title updated",    r.body?.data?.title === `Auth module v2 [${RUN_ID}]`);
  assert("PUT status updated",   r.body?.data?.status === "en_progreso");
  assert("PUT priority updated", r.body?.data?.priority === "alta");
  assert("PUT clears assignedUserId", r.body?.data?.assignedUserId === null);
}

{
  const r = await req("PUT", `/tasks/${task1.id}`, {
    title: "x", description: "y", status: "pendiente",
    // missing priority
  });
  assert("PUT missing priority → 400", r.status === 400);
  assert("PUT error has requiredFields", Array.isArray(r.body?.requiredFields));
}

{
  const r = await req("PUT", "/tasks/999999", {
    title: "x", description: "y", status: "pendiente", priority: "baja",
  });
  assert("PUT non-existent task → 404", r.status === 404);
}

// ─────────────────────────────────────────────────────────────────────────────
// Tasks — Filters (status, priority, assignedUserId)
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n─── Tasks: filters ───");

// Filter by status
{
  const r = await req("GET", `/tasks?status=en_progreso`);
  assert("GET /tasks?status=en_progreso → 200", r.status === 200);
  assert("status filter: all results match", r.body?.data?.every((t) => t.status === "en_progreso"));
  // task1 (updated to en_progreso) and task2 should be in results
  assert("status filter: includes task2", r.body?.data?.some((t) => t.id === task2.id));
}

// Filter by priority
{
  const r = await req("GET", `/tasks?priority=alta`);
  assert("GET /tasks?priority=alta → 200", r.status === 200);
  assert("priority filter: all results are alta", r.body?.data?.every((t) => t.priority === "alta"));
  assert("priority filter: includes task2 (alta)", r.body?.data?.some((t) => t.id === task2.id));
}

{
  const r = await req("GET", `/tasks?priority=baja`);
  assert("GET /tasks?priority=baja → 200", r.status === 200);
  assert("priority baja filter: includes task3", r.body?.data?.some((t) => t.id === task3.id));
}

// Filter by invalid values
{
  const r = await req("GET", "/tasks?status=badstatus");
  assert("GET /tasks?status=invalid → 400", r.status === 400);
}
{
  const r = await req("GET", "/tasks?priority=urgent");
  assert("GET /tasks?priority=invalid → 400", r.status === 400);
}

// Combined filter
{
  const r = await req("GET", `/tasks?status=en_progreso&priority=alta`);
  assert("GET combined status+priority → 200", r.status === 200);
  assert("combined filter: all match both criteria",
    r.body?.data?.every((t) => t.status === "en_progreso" && t.priority === "alta"));
}

// ─────────────────────────────────────────────────────────────────────────────
// Tasks — assignment via userId (DB-backed)
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n─── Tasks: assignment ───");

// Assign task to non-existent task
{
  const r = await req("PATCH", "/tasks/999999/assign", { userId: String(alice.id) });
  assert("PATCH /assign non-existent task → 404", r.status === 404);
}

// Missing userId
{
  const r = await req("PATCH", `/tasks/${task1.id}/assign`, {});
  assert("PATCH /assign missing userId → 400", r.status === 400);
  assert("error mentions userId", r.body?.error?.includes("userId"));
}

// Invalid userId types
{
  const r = await req("PATCH", `/tasks/${task1.id}/assign`, { userId: 42 });
  assert("PATCH /assign numeric userId → 400", r.status === 400);
}
{
  const r = await req("PATCH", `/tasks/${task1.id}/assign`, { userId: "  " });
  assert("PATCH /assign whitespace userId → 400", r.status === 400);
}

// Non-existent user
{
  const r = await req("PATCH", `/tasks/${task1.id}/assign`, { userId: "999999" });
  assert("PATCH /assign non-existent userId → 404", r.status === 404);
}

// Valid assignment (alice)
{
  const r = await req("PATCH", `/tasks/${task1.id}/assign`, { userId: String(alice.id) });
  assert("PATCH /assign valid userId Alice → 200", r.status === 200);
  assert("assignedUserId = Alice id",   r.body?.data?.assignedUserId === alice.id);
  assert("assignedTo = Alice name",     r.body?.data?.assignedTo === "Alice Test");
  assert("message confirms assignment", r.body?.message?.includes("Alice Test"));
}

// Confirm filter by assignedUserId works
{
  const r = await req("GET", `/tasks?assignedUserId=${alice.id}`);
  assert("GET /tasks?assignedUserId filter → 200", r.status === 200);
  assert("assignedUserId filter: all match", r.body?.data?.every((t) => t.assignedUserId === alice.id));
  assert("assignedUserId filter: includes task1", r.body?.data?.some((t) => t.id === task1.id));
}

// Combined filter: assignedUserId + status
{
  const r = await req("GET", `/tasks?assignedUserId=${alice.id}&status=en_progreso`);
  assert("GET combined assignedUserId+status → 200", r.status === 200);
  assert("combined filter all match both",
    r.body?.data?.every((t) => t.assignedUserId === alice.id && t.status === "en_progreso"));
}

// Reassign to Bob
{
  const r = await req("PATCH", `/tasks/${task1.id}/assign`, { userId: String(bob.id) });
  assert("PATCH /assign reassign to Bob → 200", r.status === 200);
  assert("assignedUserId updated to Bob", r.body?.data?.assignedUserId === bob.id);
  assert("assignedTo updated to Bob",     r.body?.data?.assignedTo === "Bob Test");
}

// Unassign (null)
{
  const r = await req("PATCH", `/tasks/${task1.id}/assign`, { userId: null });
  assert("PATCH /assign null unassigns → 200", r.status === 200);
  assert("assignedUserId is null after unassign", r.body?.data?.assignedUserId === null);
  assert("assignedTo is null after unassign",     r.body?.data?.assignedTo === null);
}

// ─────────────────────────────────────────────────────────────────────────────
// Tasks — status updates (DB-backed)
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n─── Tasks: status ───");

{
  const r = await req("PATCH", "/tasks/999999/status", { status: "completada" });
  assert("PATCH /status non-existent → 404", r.status === 404);
}
{
  const r = await req("PATCH", `/tasks/${task2.id}/status`, {});
  assert("PATCH /status missing field → 400", r.status === 400);
}
{
  const r = await req("PATCH", `/tasks/${task2.id}/status`, { status: "done" });
  assert("PATCH /status invalid value → 400", r.status === 400);
  assert("allowedValues returned", Array.isArray(r.body?.allowedValues));
}
{
  const r = await req("PATCH", `/tasks/${task2.id}/status`, { status: "completada" });
  assert("PATCH /status valid → 200", r.status === 200);
  assert("status updated to completada", r.body?.data?.status === "completada");
  assert("priority preserved after status update", typeof r.body?.data?.priority === "string");
  assert("updatedAt present", typeof r.body?.data?.updatedAt === "string");
}

// All four valid statuses cycle
for (const s of ["pendiente", "en_progreso", "cancelada", "completada"]) {
  const r = await req("PATCH", `/tasks/${task3.id}/status`, { status: s });
  assert(`PATCH /status → ${s}`, r.status === 200 && r.body?.data?.status === s);
}

// ─────────────────────────────────────────────────────────────────────────────
// Tasks — delete (DB-backed)
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n─── Tasks: delete ───");

{
  const r = await req("DELETE", "/tasks/999999");
  assert("DELETE non-existent → 404", r.status === 404);
}
{
  const r = await req("DELETE", `/tasks/${task3.id}`);
  assert("DELETE /tasks/:id → 200", r.status === 200);
  assert("deleted task id matches", r.body?.data?.id === task3.id);
}
{
  const r = await req("GET", `/tasks/${task3.id}`);
  assert("GET deleted task → 404 (confirmed gone from DB)", r.status === 404);
}

// Cleanup: delete task1 and task2 created by this test run
await req("DELETE", `/tasks/${task1.id}`);
await req("DELETE", `/tasks/${task2.id}`);

// ─────────────────────────────────────────────────────────────────────────────
// Summary
// ─────────────────────────────────────────────────────────────────────────────
console.log(`\n${"─".repeat(50)}`);
console.log(`Results: ${passed} passed, ${failed} failed`);

if (failed > 0) process.exit(1);
