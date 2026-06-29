export type TaskStatus =
  | "pendiente"
  | "en_progreso"
  | "completada"
  | "cancelada";

export interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  /** Free-form name set on creation, or the user's name once assigned via userId */
  assignedTo: string | null;
  /** Reference to the registered user; null if unassigned or assigned by name only */
  assignedUserId: string | null;
  createdAt: string;
}

export const VALID_STATUSES: TaskStatus[] = [
  "pendiente",
  "en_progreso",
  "completada",
  "cancelada",
];

// In-memory store
export const tasks: Task[] = [];

let nextId = 1;

export function generateId(): string {
  return String(nextId++);
}
