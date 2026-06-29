import { Router, type IRouter, type Request, type Response } from "express";
import { db, tasksTable, usersTable, taskStatusEnum, taskPriorityEnum } from "@workspace/db";
import { eq, and, type SQL } from "drizzle-orm";
import { getIO } from "../lib/io";

const router: IRouter = Router();

// ─── Constants ───────────────────────────────────────────────────────────────

const VALID_STATUSES = taskStatusEnum.enumValues;   // readonly tuple
const VALID_PRIORITIES = taskPriorityEnum.enumValues;

type TaskStatus   = typeof VALID_STATUSES[number];
type TaskPriority = typeof VALID_PRIORITIES[number];

// ─── Helpers ────────────────────────────────────────────────────────────────

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim() !== "";
}

function isNullOrNonEmptyString(v: unknown): v is string | null {
  return v === null || isNonEmptyString(v);
}

function isValidStatus(v: unknown): v is TaskStatus {
  return typeof v === "string" && (VALID_STATUSES as readonly string[]).includes(v);
}

function isValidPriority(v: unknown): v is TaskPriority {
  return typeof v === "string" && (VALID_PRIORITIES as readonly string[]).includes(v);
}

/** Express 5 types params as string | string[]; normalise to string. */
function paramId(req: Request, key: string): number {
  const v = req.params[key];
  const raw = Array.isArray(v) ? (v[0] ?? "") : (v ?? "");
  return parseInt(raw, 10);
}

function badRequest(
  res: Response,
  message: string,
  extra?: Record<string, unknown>,
): void {
  res.status(400).json({ error: message, ...extra });
}

function notFound(res: Response, id: number): void {
  res.status(404).json({ error: `Task with id '${id}' not found` });
}

// ─── Routes ─────────────────────────────────────────────────────────────────

// GET /tasks — list tasks with optional filters: status, priority, assignedUserId
router.get("/tasks", async (req: Request, res: Response) => {
  const { status, priority, assignedUserId } = req.query;

  // Validate individual filter values before querying
  if (status !== undefined && !isValidStatus(status)) {
    badRequest(res, "Invalid status filter", { allowedValues: [...VALID_STATUSES] });
    return;
  }
  if (priority !== undefined && !isValidPriority(priority)) {
    badRequest(res, "Invalid priority filter", { allowedValues: [...VALID_PRIORITIES] });
    return;
  }
  if (assignedUserId !== undefined && !/^\d+$/.test(String(assignedUserId))) {
    badRequest(res, "Invalid assignedUserId filter: must be a positive integer");
    return;
  }

  const conditions: SQL[] = [];
  if (status)        conditions.push(eq(tasksTable.status,         status as TaskStatus));
  if (priority)      conditions.push(eq(tasksTable.priority,       priority as TaskPriority));
  if (assignedUserId) conditions.push(eq(tasksTable.assignedUserId, parseInt(String(assignedUserId), 10)));

  const rows = await db
    .select()
    .from(tasksTable)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(tasksTable.id);

  res.json({ data: rows, total: rows.length });
});

// GET /tasks/:id — get a single task
router.get("/tasks/:id", async (req: Request, res: Response) => {
  const id = paramId(req, "id");
  const [task] = await db.select().from(tasksTable).where(eq(tasksTable.id, id)).limit(1);
  if (!task) { notFound(res, id); return; }
  res.json({ data: task });
});

// POST /tasks — create a new task
router.post("/tasks", async (req: Request, res: Response) => {
  const { title, description, status, priority, assignedTo } =
    req.body as Record<string, unknown>;

  if (!isNonEmptyString(title)) {
    badRequest(res, "Missing or invalid field: title must be a non-empty string", {
      requiredFields: ["title"],
    });
    return;
  }
  if (typeof description !== "string") {
    badRequest(res, "Missing or invalid field: description must be a string", {
      requiredFields: ["description"],
    });
    return;
  }
  if (status !== undefined && !isValidStatus(status)) {
    badRequest(res, "Invalid status value", { allowedValues: [...VALID_STATUSES] });
    return;
  }
  if (priority !== undefined && !isValidPriority(priority)) {
    badRequest(res, "Invalid priority value", { allowedValues: [...VALID_PRIORITIES] });
    return;
  }
  if (assignedTo !== undefined && !isNullOrNonEmptyString(assignedTo)) {
    badRequest(res, "Invalid field: assignedTo must be a non-empty string or null");
    return;
  }

  const [newTask] = await db
    .insert(tasksTable)
    .values({
      title: title.trim(),
      description: description.trim(),
      status: isValidStatus(status) ? status : "pendiente",
      priority: isValidPriority(priority) ? priority : "media",
      assignedTo: isNonEmptyString(assignedTo) ? assignedTo.trim() : null,
      assignedUserId: null,
    })
    .returning();

  getIO().emit("taskCreated", newTask);
  res.status(201).json({ data: newTask, message: "Task created successfully" });
});

// PUT /tasks/:id — full replacement of a task
router.put("/tasks/:id", async (req: Request, res: Response) => {
  const id = paramId(req, "id");

  const existing = await db.select().from(tasksTable).where(eq(tasksTable.id, id)).limit(1);
  if (existing.length === 0) { notFound(res, id); return; }

  const { title, description, status, priority, assignedTo } =
    req.body as Record<string, unknown>;

  if (!isNonEmptyString(title)) {
    badRequest(res, "Missing or invalid field: title must be a non-empty string", {
      requiredFields: ["title"],
    });
    return;
  }
  if (typeof description !== "string") {
    badRequest(res, "Missing or invalid field: description must be a string", {
      requiredFields: ["description"],
    });
    return;
  }
  if (!isValidStatus(status)) {
    badRequest(res, "Missing or invalid field: status must be one of the allowed values", {
      requiredFields: ["status"],
      allowedValues: [...VALID_STATUSES],
    });
    return;
  }
  if (!isValidPriority(priority)) {
    badRequest(res, "Missing or invalid field: priority must be one of the allowed values", {
      requiredFields: ["priority"],
      allowedValues: [...VALID_PRIORITIES],
    });
    return;
  }
  if (assignedTo !== undefined && !isNullOrNonEmptyString(assignedTo)) {
    badRequest(res, "Invalid field: assignedTo must be a non-empty string or null");
    return;
  }

  const [updated] = await db
    .update(tasksTable)
    .set({
      title: title.trim(),
      description: description.trim(),
      status,
      priority,
      assignedTo: isNonEmptyString(assignedTo) ? assignedTo.trim() : null,
      // PUT replaces the whole resource — clears user assignment link
      assignedUserId: null,
    })
    .where(eq(tasksTable.id, id))
    .returning();

  getIO().emit("taskUpdated", updated);
  res.json({ data: updated, message: "Task updated successfully" });
});

// PATCH /tasks/:id/assign — assign a task to a registered user
router.patch("/tasks/:id/assign", async (req: Request, res: Response) => {
  const id = paramId(req, "id");

  const existing = await db.select().from(tasksTable).where(eq(tasksTable.id, id)).limit(1);
  if (existing.length === 0) { notFound(res, id); return; }

  const { userId } = req.body as Record<string, unknown>;

  if (userId === undefined) {
    badRequest(res, "Missing required field: userId (use null to unassign)", {
      requiredFields: ["userId"],
    });
    return;
  }

  // null → unassign
  if (userId === null) {
    const [updated] = await db
      .update(tasksTable)
      .set({ assignedUserId: null, assignedTo: null })
      .where(eq(tasksTable.id, id))
      .returning();
    getIO().emit("taskAssigned", updated);
    res.json({ data: updated, message: "Task unassigned successfully" });
    return;
  }

  if (!isNonEmptyString(userId)) {
    badRequest(res, "Invalid field: userId must be a non-empty string or null");
    return;
  }

  const numericUserId = parseInt(userId.trim(), 10);
  if (isNaN(numericUserId)) {
    badRequest(res, "Invalid field: userId must be a numeric id or null");
    return;
  }

  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, numericUserId))
    .limit(1);

  if (!user) {
    res.status(404).json({ error: `User with id '${userId}' not found` });
    return;
  }

  const [updated] = await db
    .update(tasksTable)
    .set({ assignedUserId: user.id, assignedTo: user.name })
    .where(eq(tasksTable.id, id))
    .returning();

  getIO().emit("taskAssigned", updated);
  res.json({
    data: updated,
    message: `Task assigned to '${user.name}' successfully`,
  });
});

// PATCH /tasks/:id/status — update status only
router.patch("/tasks/:id/status", async (req: Request, res: Response) => {
  const id = paramId(req, "id");

  const existing = await db.select().from(tasksTable).where(eq(tasksTable.id, id)).limit(1);
  if (existing.length === 0) { notFound(res, id); return; }

  const { status } = req.body as Record<string, unknown>;

  if (status === undefined || status === null) {
    badRequest(res, "Missing required field: status", { requiredFields: ["status"] });
    return;
  }
  if (!isValidStatus(status)) {
    badRequest(res, "Invalid status value", {
      requiredFields: ["status"],
      allowedValues: [...VALID_STATUSES],
    });
    return;
  }

  const [updated] = await db
    .update(tasksTable)
    .set({ status })
    .where(eq(tasksTable.id, id))
    .returning();

  getIO().emit("taskStatusUpdated", updated);
  res.json({ data: updated, message: "Task status updated successfully" });
});

// DELETE /tasks/:id — delete a task
router.delete("/tasks/:id", async (req: Request, res: Response) => {
  const id = paramId(req, "id");

  const existing = await db.select().from(tasksTable).where(eq(tasksTable.id, id)).limit(1);
  if (existing.length === 0) { notFound(res, id); return; }

  const [deleted] = await db
    .delete(tasksTable)
    .where(eq(tasksTable.id, id))
    .returning();

  getIO().emit("taskDeleted", { id: deleted.id, task: deleted });
  res.json({ data: deleted, message: "Task deleted successfully" });
});

export default router;
