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
  assignedTo: string | null;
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
