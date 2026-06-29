/**
 * TaskFlow Solutions — Integration Test Suite
 * Runs against a live server at http://localhost:80/api
 */

const BASE = "http://localhost:80/api";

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
  assert("GET /health has uptime (number)", typeof r.body?.uptime === "number");
  assert("GET /health has timestamp", typeof r.body?.timestamp === "string");
}

{
  const r = await req("GET", "/healthz");
  assert("GET /healthz → 200 (legacy alias)", r.status === 200);
  assert("GET /healthz status ok", r.body?.status === "ok");
}

// ─────────────────────────────────────────────────────────────────────────────
// Users — registration
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n─── Users: registration ───");

{
  const r = await req("GET", "/users");
  assert("GET /users → 200 (initially empty)", r.status === 200);
  assert("GET /users returns data array", Array.isArray(r.body?.data));
  assert("GET /users total is 0", r.body?.total === 0);
}

// Missing fields
{
  const r = await req("POST", "/users", {});
  assert("POST /users empty body → 400", r.status === 400);
  assert("error mentions name", r.body?.error?.includes("name"));
}

{
  const r = await req("POST", "/users", { name: "Alice" });
  assert("POST /users missing email → 400", r.status === 400);
  assert("error mentions email", r.body?.error?.includes("email"));
}

{
  const r = await req("POST", "/users", { name: "   ", email: "a@b.com" });
  assert("POST /users whitespace-only name → 400", r.status === 400);
}

{
  const r = await req("POST", "/users", { name: "Alice", email: "not-an-email" });
  assert("POST /users malformed email → 400", r.status === 400);
}

{
  const r = await req("POST", "/users", { name: "Alice", email: "@nodomain" });
  assert("POST /users no-local email → 400", r.status === 400);
}

let alice, bob;

{
  const r = await req("POST", "/users", { name: "Alice", email: "alice@example.com" });
  assert("POST /users Alice → 201", r.status === 201);
  assert("Alice has string id", typeof r.body?.data?.id === "string");
  assert("Alice name preserved", r.body?.data?.name === "Alice");
  assert("Alice email normalised to lowercase", r.body?.data?.email === "alice@example.com");
  assert("Alice has createdAt string", typeof r.body?.data?.createdAt === "string");
  assert("Alice message returned", r.body?.message?.includes("successfully"));
  alice = r.body?.data;
}

{
  const r = await req("POST", "/users", { name: "Bob", email: "bob@example.com" });
  assert("POST /users Bob → 201", r.status === 201);
  bob = r.body?.data;
}

// Duplicate email — case-insensitive
{
  const r = await req("POST", "/users", { name: "Alice2", email: "ALICE@example.com" });
  assert("POST /users duplicate email (case-insensitive) → 409", r.status === 409);
  assert("409 error mentions already exists", r.body?.error?.includes("already exists"));
}

{
  const r = await req("GET", "/users");
  assert("GET /users lists 2 users", r.body?.total === 2);
  assert("GET /users has Alice", r.body?.data?.some((u) => u.id === alice.id));
  assert("GET /users has Bob", r.body?.data?.some((u) => u.id === bob.id));
}

// ─────────────────────────────────────────────────────────────────────────────
// Tasks — CRUD
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n─── Tasks: CRUD ───");

let task1, task2;

{
  const r = await req("GET", "/tasks");
  assert("GET /tasks → 200 (initially empty)", r.status === 200);
  assert("GET /tasks data is array", Array.isArray(r.body?.data));
}

// Validation
{
  const r = await req("POST", "/tasks", { title: "", description: "x" });
  assert("POST /tasks empty title → 400", r.status === 400);
}

{
  const r = await req("POST", "/tasks", { title: "   ", description: "x" });
  assert("POST /tasks whitespace title → 400", r.status === 400);
}

{
  const r = await req("POST", "/tasks", { title: "T", description: 123 });
  assert("POST /tasks numeric description → 400", r.status === 400);
}

{
  const r = await req("POST", "/tasks", { title: "T", description: "d", status: "flying" });
  assert("POST /tasks invalid status → 400", r.status === 400);
  assert("allowedValues returned", Array.isArray(r.body?.allowedValues));
}

{
  const r = await req("POST", "/tasks", { title: "T", description: "d", assignedTo: 99 });
  assert("POST /tasks invalid assignedTo type → 400", r.status === 400);
}

// Create tasks
{
  const r = await req("POST", "/tasks", { title: "Fix login bug", description: "Mobile login broken" });
  assert("POST /tasks → 201", r.status === 201);
  assert("task has id", typeof r.body?.data?.id === "string");
  assert("task status defaults to pendiente", r.body?.data?.status === "pendiente");
  assert("task assignedUserId is null", r.body?.data?.assignedUserId === null);
  assert("task assignedTo is null", r.body?.data?.assignedTo === null);
  task1 = r.body?.data;
}

{
  const r = await req("POST", "/tasks", {
    title: "Design dashboard",
    description: "Wireframes",
    status: "en_progreso",
  });
  assert("POST /tasks with status → 201", r.status === 201);
  assert("task status is en_progreso", r.body?.data?.status === "en_progreso");
  task2 = r.body?.data;
}

// Get
{
  const r = await req("GET", `/tasks/${task1.id}`);
  assert("GET /tasks/:id → 200", r.status === 200);
  assert("returns correct task id", r.body?.data?.id === task1.id);
}

{
  const r = await req("GET", "/tasks/9999");
  assert("GET /tasks/9999 → 404", r.status === 404);
}

// Filter
{
  const r = await req("GET", "/tasks?status=en_progreso");
  assert("GET /tasks?status=en_progreso → 200", r.status === 200);
  assert("filter returns only matching tasks", r.body?.data?.every((t) => t.status === "en_progreso"));
}

{
  const r = await req("GET", "/tasks?status=badstatus");
  assert("GET /tasks?status=invalid → 400", r.status === 400);
}

// PUT
{
  const r = await req("PUT", `/tasks/${task1.id}`, {
    title: "Fix login bug v2",
    description: "Updated description",
    status: "en_progreso",
  });
  assert("PUT /tasks/:id → 200", r.status === 200);
  assert("PUT updated title", r.body?.data?.title === "Fix login bug v2");
  assert("PUT updated status", r.body?.data?.status === "en_progreso");
  // PUT always clears assignedUserId (replaces entire resource)
  assert("PUT clears assignedUserId", r.body?.data?.assignedUserId === null);
}

{
  const r = await req("PUT", `/tasks/${task1.id}`, { title: "x", description: "y" });
  assert("PUT missing status → 400", r.status === 400);
  assert("PUT error has requiredFields", Array.isArray(r.body?.requiredFields));
}

{
  const r = await req("PUT", "/tasks/9999", {
    title: "x", description: "y", status: "pendiente",
  });
  assert("PUT non-existent task → 404", r.status === 404);
}

// ─────────────────────────────────────────────────────────────────────────────
// Tasks — assignment via userId
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n─── Tasks: assignment ───");

// Non-existent task
{
  const r = await req("PATCH", "/tasks/9999/assign", { userId: alice.id });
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

{
  const r = await req("PATCH", `/tasks/${task1.id}/assign`, { userId: "" });
  assert("PATCH /assign empty-string userId → 400", r.status === 400);
}

// Non-existent user
{
  const r = await req("PATCH", `/tasks/${task1.id}/assign`, { userId: "9999" });
  assert("PATCH /assign non-existent userId → 404", r.status === 404);
  assert("error mentions user id 9999", r.body?.error?.includes("9999"));
}

// Valid assignment
{
  const r = await req("PATCH", `/tasks/${task1.id}/assign`, { userId: alice.id });
  assert("PATCH /assign valid userId → 200", r.status === 200);
  assert("assignedUserId = Alice id", r.body?.data?.assignedUserId === alice.id);
  assert("assignedTo = Alice name", r.body?.data?.assignedTo === "Alice");
  assert("message confirms Alice", r.body?.message?.includes("Alice"));
}

{
  const r = await req("GET", `/tasks/${task1.id}`);
  assert("GET task reflects assignedUserId", r.body?.data?.assignedUserId === alice.id);
  assert("GET task reflects assignedTo name", r.body?.data?.assignedTo === "Alice");
}

// Reassign to Bob
{
  const r = await req("PATCH", `/tasks/${task1.id}/assign`, { userId: bob.id });
  assert("PATCH /assign reassign to Bob → 200", r.status === 200);
  assert("assignedUserId updated to Bob", r.body?.data?.assignedUserId === bob.id);
  assert("assignedTo updated to Bob name", r.body?.data?.assignedTo === "Bob");
}

// Unassign (null)
{
  const r = await req("PATCH", `/tasks/${task1.id}/assign`, { userId: null });
  assert("PATCH /assign userId null unassigns → 200", r.status === 200);
  assert("assignedUserId is null", r.body?.data?.assignedUserId === null);
  assert("assignedTo is null", r.body?.data?.assignedTo === null);
  assert("message says unassigned", r.body?.message?.includes("unassigned"));
}

// PUT clears userId link even if task was assigned
{
  // First assign alice
  await req("PATCH", `/tasks/${task1.id}/assign`, { userId: alice.id });
  // Then full PUT without preserving the assignment
  const r = await req("PUT", `/tasks/${task1.id}`, {
    title: "Fix login bug v3",
    description: "Full update",
    status: "pendiente",
  });
  assert("PUT after assignment clears assignedUserId", r.body?.data?.assignedUserId === null);
  assert("PUT after assignment clears assignedTo", r.body?.data?.assignedTo === null);
}

// ─────────────────────────────────────────────────────────────────────────────
// Tasks — status updates
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n─── Tasks: status ───");

// Non-existent task
{
  const r = await req("PATCH", "/tasks/9999/status", { status: "completada" });
  assert("PATCH /status non-existent task → 404", r.status === 404);
}

{
  const r = await req("PATCH", `/tasks/${task2.id}/status`, {});
  assert("PATCH /status missing status → 400", r.status === 400);
  assert("requiredFields includes status", r.body?.requiredFields?.includes("status"));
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
}

{
  // Cycle through all valid statuses
  for (const s of ["pendiente", "en_progreso", "cancelada"]) {
    const r = await req("PATCH", `/tasks/${task2.id}/status`, { status: s });
    assert(`PATCH /status → ${s}`, r.status === 200 && r.body?.data?.status === s);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Tasks — delete
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n─── Tasks: delete ───");

{
  const r = await req("DELETE", "/tasks/9999");
  assert("DELETE non-existent → 404", r.status === 404);
}

{
  const r = await req("DELETE", `/tasks/${task2.id}`);
  assert("DELETE /tasks/:id → 200", r.status === 200);
  assert("deleted task id matches", r.body?.data?.id === task2.id);
  assert("message says deleted", r.body?.message?.includes("deleted"));
}

{
  const r = await req("GET", `/tasks/${task2.id}`);
  assert("GET deleted task → 404", r.status === 404);
}

// ─────────────────────────────────────────────────────────────────────────────
// Summary
// ─────────────────────────────────────────────────────────────────────────────
console.log(`\n${"─".repeat(50)}`);
console.log(`Results: ${passed} passed, ${failed} failed`);

if (failed > 0) process.exit(1);
