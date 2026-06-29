import { Router, type IRouter, type Request, type Response } from "express";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router: IRouter = Router();

// ─── Helpers ────────────────────────────────────────────────────────────────

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim() !== "";
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidEmail(v: unknown): v is string {
  return isNonEmptyString(v) && EMAIL_RE.test((v as string).trim());
}

function badRequest(
  res: Response,
  message: string,
  extra?: Record<string, unknown>,
): void {
  res.status(400).json({ error: message, ...extra });
}

// ─── Routes ─────────────────────────────────────────────────────────────────

// GET /users — list all registered users
router.get("/users", async (_req: Request, res: Response) => {
  const rows = await db.select().from(usersTable).orderBy(usersTable.id);
  res.json({ data: rows, total: rows.length });
});

// POST /users — register a new user
router.post("/users", async (req: Request, res: Response) => {
  const { name, email } = req.body as Record<string, unknown>;

  if (!isNonEmptyString(name)) {
    badRequest(res, "Missing or invalid field: name must be a non-empty string", {
      requiredFields: ["name"],
    });
    return;
  }

  if (!isValidEmail(email)) {
    badRequest(res, "Missing or invalid field: email must be a valid email address", {
      requiredFields: ["email"],
    });
    return;
  }

  const normalizedEmail = (email as string).trim().toLowerCase();

  // Uniqueness check
  const existing = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.email, normalizedEmail))
    .limit(1);

  if (existing.length > 0) {
    res.status(409).json({
      error: `A user with email '${normalizedEmail}' already exists`,
    });
    return;
  }

  const [newUser] = await db
    .insert(usersTable)
    .values({ name: (name as string).trim(), email: normalizedEmail })
    .returning();

  res.status(201).json({ data: newUser, message: "User registered successfully" });
});

export default router;
