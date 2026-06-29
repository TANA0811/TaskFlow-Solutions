import { Router, type IRouter, type Request, type Response } from "express";
import {
  tasks,
  generateId,
  VALID_STATUSES,
  type Task,
  type TaskStatus,
} from "../data/tasks";
import { findUserById } from "../data/users";
import { getIO } from "../lib/io";

const router: IRouter = Router();

// ─── Helpers ────────────────────────────────────────────────────────────────

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim() !== "";
}

function isNullOrNonEmptyString(v: unknown): v is string | null {
  return v === null || isNonEmptyString(v);
}

function isValidStatus(v: unknown): v is TaskStatus {
  return typeof v === "string" && (VALID_STATUSES as string[]).includes(v);
}

/** Express 5 types params as string | string[]; normalise to string. */
function paramId(req: Request, key: string): string {
  const v = req.params[key];
  return Array.isArray(v) ? v[0] ?? "" : v ?? "";
}

function badRequest(
  res: Response,
  message: string,
  extra?: Record<string, unknown>,
): void {
  res.status(400).json({ error: message, ...extra });
}

function notFound(res: Response, id: string): void {
  res.status(404).json({ error: `Task with id '${id}' not found` });
}

// ─── Routes ─────────────────────────────────────────────────────────────────

// GET /tasks — list all tasks, optional ?status filter
router.get("/tasks", (req: Request, res: Response) => {
  const { status } = req.query;

  if (status !== undefined) {
    if (!isValidStatus(status)) {
      badRequest(res, "Invalid status filter", { allowedValues: VALID_STATUSES });
      return;
    }
    const filtered = tasks.filter((t) => t.status === status);
    res.json({ data: filtered, total: filtered.length });
    return;
  }

  res.json({ data: tasks, total: tasks.length });
});

// GET /tasks/:id — get a single task
router.get("/tasks/:id", (req: Request, res: Response) => {
  const id = paramId(req, "id");
  const task = tasks.find((t) => t.id === id);
  if (!task) { notFound(res, id); return; }
  res.json({ data: task });
});

// POST /tasks — create a new task
router.post("/tasks", (req: Request, res: Response) => {
  const { title, description, status, assignedTo } = req.body as Record<string, unknown>;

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
    badRequest(res, "Invalid status value", { allowedValues: VALID_STATUSES });
    return;
  }
  if (assignedTo !== undefined && !isNullOrNonEmptyString(assignedTo)) {
    badRequest(res, "Invalid field: assignedTo must be a non-empty string or null");
    return;
  }

  const newTask: Task = {
    id: generateId(),
    title: title.trim(),
    description: description.trim(),
    status: isValidStatus(status) ? status : "pendiente",
    assignedTo: isNonEmptyString(assignedTo) ? assignedTo.trim() : null,
    assignedUserId: null,
    createdAt: new Date().toISOString(),
  };

  tasks.push(newTask);
  getIO().emit("taskCreated", newTask);
  res.status(201).json({ data: newTask, message: "Task created successfully" });
});

// PUT /tasks/:id — full replacement of a task
router.put("/tasks/:id", (req: Request, res: Response) => {
  const id = paramId(req, "id");
  const index = tasks.findIndex((t) => t.id === id);
  if (index === -1) { notFound(res, id); return; }

  const { title, description, status, assignedTo } = req.body as Record<string, unknown>;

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
      allowedValues: VALID_STATUSES,
    });
    return;
  }
  if (assignedTo !== undefined && !isNullOrNonEmptyString(assignedTo)) {
    badRequest(res, "Invalid field: assignedTo must be a non-empty string or null");
    return;
  }

  const updated: Task = {
    ...tasks[index],
    title: title.trim(),
    description: description.trim(),
    status,
    // PUT replaces the whole resource; free-form assignedTo resets the userId link
    assignedTo: isNonEmptyString(assignedTo) ? assignedTo.trim() : null,
    assignedUserId: null,
  };

  tasks[index] = updated;
  getIO().emit("taskUpdated", updated);
  res.json({ data: updated, message: "Task updated successfully" });
});

// PATCH /tasks/:id/assign — assign a task to a registered user
router.patch("/tasks/:id/assign", (req: Request, res: Response) => {
  const id = paramId(req, "id");
  const index = tasks.findIndex((t) => t.id === id);
  if (index === -1) { notFound(res, id); return; }

  const { userId } = req.body as Record<string, unknown>;

  if (userId === undefined) {
    badRequest(res, "Missing required field: userId (use null to unassign)", {
      requiredFields: ["userId"],
    });
    return;
  }

  // null → unassign
  if (userId === null) {
    tasks[index] = { ...tasks[index], assignedUserId: null, assignedTo: null };
    getIO().emit("taskAssigned", tasks[index]);
    res.json({ data: tasks[index], message: "Task unassigned successfully" });
    return;
  }

  if (!isNonEmptyString(userId)) {
    badRequest(res, "Invalid field: userId must be a non-empty string or null");
    return;
  }

  const user = findUserById(userId.trim());
  if (!user) {
    res.status(404).json({ error: `User with id '${userId}' not found` });
    return;
  }

  tasks[index] = {
    ...tasks[index],
    assignedUserId: user.id,
    assignedTo: user.name,
  };

  getIO().emit("taskAssigned", tasks[index]);
  res.json({
    data: tasks[index],
    message: `Task assigned to '${user.name}' successfully`,
  });
});

// PATCH /tasks/:id/status — update status only
router.patch("/tasks/:id/status", (req: Request, res: Response) => {
  const id = paramId(req, "id");
  const index = tasks.findIndex((t) => t.id === id);
  if (index === -1) { notFound(res, id); return; }

  const { status } = req.body as Record<string, unknown>;

  if (status === undefined || status === null) {
    badRequest(res, "Missing required field: status", { requiredFields: ["status"] });
    return;
  }
  if (!isValidStatus(status)) {
    badRequest(res, "Invalid status value", {
      requiredFields: ["status"],
      allowedValues: VALID_STATUSES,
    });
    return;
  }

  tasks[index] = { ...tasks[index], status };
  getIO().emit("taskStatusUpdated", tasks[index]);
  res.json({ data: tasks[index], message: "Task status updated successfully" });
});

// DELETE /tasks/:id — delete a task
router.delete("/tasks/:id", (req: Request, res: Response) => {
  const id = paramId(req, "id");
  const index = tasks.findIndex((t) => t.id === id);
  if (index === -1) { notFound(res, id); return; }

  const [deleted] = tasks.splice(index, 1);
  getIO().emit("taskDeleted", { id: deleted.id, task: deleted });
  res.json({ data: deleted, message: "Task deleted successfully" });
});

export default router;
