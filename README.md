# TaskFlow Solutions — REST API

A collaborative task management REST API built with **Node.js**, **Express 5**, **Socket.IO**, and **PostgreSQL** (via Drizzle ORM). All data is persisted in Replit's managed PostgreSQL database.

---

## Running the API on Replit

```bash
# Start the API server
pnpm --filter @workspace/api-server run dev
```

The workflow starts automatically. Requests are proxied through port `80` at the `/api` prefix.

### Database

Replit provisions a PostgreSQL database automatically — no setup needed. The schema is applied with:

```bash
pnpm --filter @workspace/db run push
```

Environment variables (`DATABASE_URL`, `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`) are injected by Replit; you do not need to set them manually.

---

## Running the tests

```bash
pnpm --filter @workspace/api-server run test
```

The test suite hits the live server at `http://localhost:80/api`, uses a timestamped `RUN_ID` for unique test records, and cleans up created tasks at the end.

---

## Base URL

```
http://localhost:80/api
```

**Public preview:**
```
https://<repl-domain>/api
```

---

## Socket.IO — Real-time events

Connect a Socket.IO client to receive live task events:

```js
import { io } from "socket.io-client";
const socket = io("http://localhost:80");

socket.on("taskCreated",       (task) => console.log("New task:", task));
socket.on("taskUpdated",       (task) => console.log("Task updated:", task));
socket.on("taskAssigned",      (task) => console.log("Task assigned:", task));
socket.on("taskStatusUpdated", (task) => console.log("Status changed:", task));
socket.on("taskDeleted",       ({ id, task }) => console.log("Deleted:", id));
```

| Event               | Trigger                   | Payload                      |
|---------------------|---------------------------|------------------------------|
| `taskCreated`       | `POST /tasks`             | Full task object             |
| `taskUpdated`       | `PUT /tasks/:id`          | Updated task object          |
| `taskAssigned`      | `PATCH /tasks/:id/assign` | Task with new assignment     |
| `taskStatusUpdated` | `PATCH /tasks/:id/status` | Task with new status         |
| `taskDeleted`       | `DELETE /tasks/:id`       | `{ id, task }` object        |

---

## Database Schema

### `users` table

| Column       | Type                     | Notes                        |
|--------------|--------------------------|------------------------------|
| `id`         | `SERIAL PRIMARY KEY`     | Auto-incremented integer     |
| `name`       | `TEXT NOT NULL`          |                              |
| `email`      | `TEXT NOT NULL UNIQUE`   | Stored lowercase             |
| `created_at` | `TIMESTAMPTZ NOT NULL`   | Set automatically            |

### `tasks` table

| Column            | Type                     | Notes                                      |
|-------------------|--------------------------|--------------------------------------------|
| `id`              | `SERIAL PRIMARY KEY`     | Auto-incremented integer                   |
| `title`           | `TEXT NOT NULL`          |                                            |
| `description`     | `TEXT NOT NULL`          |                                            |
| `priority`        | `task_priority NOT NULL` | Enum: `baja`, `media`, `alta` (default `media`) |
| `status`          | `task_status NOT NULL`   | Enum: `pendiente`, `en_progreso`, `completada`, `cancelada` (default `pendiente`) |
| `assigned_user_id`| `INTEGER` → FK `users.id`| Nullable; cleared if user is deleted       |
| `assigned_to`     | `TEXT`                   | Denormalised user name for fast reads      |
| `created_at`      | `TIMESTAMPTZ NOT NULL`   | Set automatically                          |
| `updated_at`      | `TIMESTAMPTZ NOT NULL`   | Updated automatically on every write       |

---

## API Reference

### Health

#### `GET /api/health`
```json
{ "status": "ok", "uptime": 42.1, "timestamp": "2024-01-15T10:00:00.000Z" }
```

#### `GET /api/healthz`
Legacy alias — `{ "status": "ok" }`.

---

### Users

#### `GET /api/users`
List all registered users.

```bash
curl http://localhost:80/api/users
```

**Response `200`:**
```json
{ "data": [...], "total": 2 }
```

---

#### `POST /api/users`
Register a new user. Email must be unique (case-insensitive).

**Required:** `name` (string), `email` (valid email)

```bash
curl -X POST http://localhost:80/api/users \
  -H "Content-Type: application/json" \
  -d '{"name":"Alexandra Thais","email":"alexandra@taskflow.com"}'
```

**Response `201`:**
```json
{
  "data": {
    "id": 1,
    "name": "Alexandra Thais",
    "email": "alexandra@taskflow.com",
    "createdAt": "2024-01-15T10:00:00.000Z"
  },
  "message": "User registered successfully"
}
```

**`409`** if email already exists. **`400`** if fields are missing or invalid.

---

### Tasks

#### `GET /api/tasks`
List tasks. Supports optional filters as query parameters — any combination works.

| Parameter      | Type    | Description                                 |
|----------------|---------|---------------------------------------------|
| `status`       | string  | Filter by status enum value                 |
| `priority`     | string  | Filter by priority enum value               |
| `assignedUserId` | number | Filter by assigned user id                |

```bash
# All tasks
curl http://localhost:80/api/tasks

# Filter by status
curl "http://localhost:80/api/tasks?status=pendiente"
curl "http://localhost:80/api/tasks?status=en_progreso"

# Filter by priority
curl "http://localhost:80/api/tasks?priority=alta"
curl "http://localhost:80/api/tasks?priority=baja"

# Filter by assigned user
curl "http://localhost:80/api/tasks?assignedUserId=1"

# Combined filters (AND logic)
curl "http://localhost:80/api/tasks?status=en_progreso&priority=alta"
curl "http://localhost:80/api/tasks?assignedUserId=1&status=en_progreso"
curl "http://localhost:80/api/tasks?status=pendiente&priority=media&assignedUserId=2"
```

**Response `200`:**
```json
{ "data": [...], "total": 3 }
```

---

#### `GET /api/tasks/:id`
Get a single task by id.

**Response `200`:**
```json
{
  "data": {
    "id": 1,
    "title": "Fix login bug",
    "description": "Users cannot log in on mobile",
    "priority": "alta",
    "status": "en_progreso",
    "assignedTo": "Alexandra Thais",
    "assignedUserId": 1,
    "createdAt": "2024-01-15T10:00:00.000Z",
    "updatedAt": "2024-01-15T11:00:00.000Z"
  }
}
```

**`404`** if task not found.

---

#### `POST /api/tasks`
Create a new task. Emits `taskCreated` over Socket.IO.

**Required:** `title` (string), `description` (string)
**Optional:** `status` (default `pendiente`), `priority` (default `media`), `assignedTo` (free-form string)

```bash
# Minimal
curl -X POST http://localhost:80/api/tasks \
  -H "Content-Type: application/json" \
  -d '{"title":"Fix login bug","description":"Users cannot log in on mobile"}'

# With priority
curl -X POST http://localhost:80/api/tasks \
  -H "Content-Type: application/json" \
  -d '{"title":"Critical outage","description":"DB down","status":"en_progreso","priority":"alta"}'

# With low priority
curl -X POST http://localhost:80/api/tasks \
  -H "Content-Type: application/json" \
  -d '{"title":"Update docs","description":"Refresh README","priority":"baja"}'
```

**Response `201`:**
```json
{
  "data": {
    "id": 4,
    "title": "Fix login bug",
    "description": "Users cannot log in on mobile",
    "priority": "media",
    "status": "pendiente",
    "assignedTo": null,
    "assignedUserId": null,
    "createdAt": "2024-01-15T10:00:00.000Z",
    "updatedAt": "2024-01-15T10:00:00.000Z"
  },
  "message": "Task created successfully"
}
```

---

#### `PUT /api/tasks/:id`
Full replacement of a task. Emits `taskUpdated`. Clears `assignedUserId` (use `PATCH /assign` to re-assign).

**Required:** `title`, `description`, `status`, `priority`

```bash
curl -X PUT http://localhost:80/api/tasks/1 \
  -H "Content-Type: application/json" \
  -d '{"title":"Fix login bug","description":"Updated description","status":"en_progreso","priority":"alta"}'
```

---

#### `PATCH /api/tasks/:id/assign`
Assign a task to a registered user. Emits `taskAssigned`. Send `null` to unassign.

**Required body field:** `userId` (string of the user's id, or `null`)

```bash
# Assign
curl -X PATCH http://localhost:80/api/tasks/1/assign \
  -H "Content-Type: application/json" \
  -d '{"userId":"1"}'

# Unassign
curl -X PATCH http://localhost:80/api/tasks/1/assign \
  -H "Content-Type: application/json" \
  -d '{"userId":null}'
```

**Response `200`:**
```json
{
  "data": {
    "id": 1,
    "assignedTo": "Alexandra Thais",
    "assignedUserId": 1,
    ...
  },
  "message": "Task assigned to 'Alexandra Thais' successfully"
}
```

**`404`** if task or user not found. **`400`** if `userId` is missing or invalid.

---

#### `PATCH /api/tasks/:id/status`
Update only the task status. Emits `taskStatusUpdated`.

**Allowed values:** `pendiente`, `en_progreso`, `completada`, `cancelada`

```bash
curl -X PATCH http://localhost:80/api/tasks/1/status \
  -H "Content-Type: application/json" \
  -d '{"status":"completada"}'
```

---

#### `DELETE /api/tasks/:id`
Delete a task. Emits `taskDeleted`.

```bash
curl -X DELETE http://localhost:80/api/tasks/1
```

---

## Enum Values

### Task Priority

| Value   | Meaning |
|---------|---------|
| `baja`  | Low     |
| `media` | Medium  |
| `alta`  | High    |

### Task Status

| Value         | Meaning      |
|---------------|--------------|
| `pendiente`   | Pending      |
| `en_progreso` | In progress  |
| `completada`  | Completed    |
| `cancelada`   | Cancelled    |

---

## HTTP Status Codes

| Code | Meaning                              |
|------|--------------------------------------|
| 200  | OK                                   |
| 201  | Created                              |
| 400  | Bad Request — validation error       |
| 404  | Not Found — task or user not found   |
| 409  | Conflict — duplicate email           |

---

## Error Response Format

```json
{
  "error": "Human-readable message",
  "requiredFields": ["title"],
  "allowedValues": ["baja", "media", "alta"]
}
```
