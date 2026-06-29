import { Router, type IRouter, type Request, type Response } from "express";
import {
  users,
  generateUserId,
  findUserByEmail,
  type User,
} from "../data/users";

const router: IRouter = Router();

// ─── Helpers ────────────────────────────────────────────────────────────────

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim() !== "";
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidEmail(v: unknown): v is string {
  return isNonEmptyString(v) && EMAIL_RE.test(v.trim());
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
router.get("/users", (_req: Request, res: Response) => {
  res.json({ data: users, total: users.length });
});

// POST /users — register a new user
router.post("/users", (req: Request, res: Response) => {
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

  if (findUserByEmail(normalizedEmail)) {
    res.status(409).json({
      error: `A user with email '${normalizedEmail}' already exists`,
    });
    return;
  }

  const newUser: User = {
    id: generateUserId(),
    name: (name as string).trim(),
    email: normalizedEmail,
    createdAt: new Date().toISOString(),
  };

  users.push(newUser);
  res.status(201).json({ data: newUser, message: "User registered successfully" });
});

export default router;
