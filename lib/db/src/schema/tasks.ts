import { pgTable, serial, text, timestamp, integer, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const taskStatusEnum = pgEnum("task_status", [
  "pendiente",
  "en_progreso",
  "completada",
  "cancelada",
]);

export const taskPriorityEnum = pgEnum("task_priority", ["baja", "media", "alta"]);

export const tasksTable = pgTable("tasks", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  priority: taskPriorityEnum("priority").notNull().default("media"),
  status: taskStatusEnum("status").notNull().default("pendiente"),
  /** FK to users.id — nullable, cleared when user is deleted */
  assignedUserId: integer("assigned_user_id").references(() => usersTable.id, {
    onDelete: "set null",
  }),
  /** Denormalised user name for fast reads without a JOIN */
  assignedTo: text("assigned_to"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const insertTaskSchema = createInsertSchema(tasksTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertTask = z.infer<typeof insertTaskSchema>;
export type DbTask = typeof tasksTable.$inferSelect;
