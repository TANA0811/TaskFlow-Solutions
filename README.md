# TaskFlow Solutions — REST API

A collaborative task management REST API built with **Node.js**, **Express 5**, **Socket.IO**, and **PostgreSQL** (via Drizzle ORM). All data is persisted in Replit's managed PostgreSQL database. Interactive API documentation is available via Swagger UI.

---

## Running the API on Replit

```bash
pnpm --filter @workspace/api-server run dev
```

The workflow starts automatically. Requests are proxied through port `80` under the `/api` prefix.

---

## Running the tests

```bash
pnpm --filter @workspace/api-server run test
```

The test suite hits the live server at `http://localhost:80/api`. It covers:

- Health endpoints
- Swagger UI availability
- Users — registration, validation, duplicate detection, PostgreSQL persistence
- Tasks — CRUD, priority field (`baja` / `media` / `alta`), all status values
- Filters — `status`, `priority`, `assignedUserId`, and all combinations
- Assignment — assigning, reassigning, and unassigning users
- Status updates — all four status transitions
- Delete — removal and 404 confirmation
- PostgreSQL persistence round-trips
- Socket.IO real-time events — `taskCreated`, `taskUpdated`, `taskAssigned`, `taskStatusUpdated`, `taskDeleted`

---

## Swagger / OpenAPI documentation

Interactive API documentation is served by **Swagger UI** at:

```
GET /api/docs
```

**Live URL:**
```
https://9e9f69fc-b631-49b8-940a-03bb88f3fc0a-00-2wspukm3iktnh.janeway.replit.dev/api/docs
```

The UI documents every endpoint, request body, query filter, response schema, enum values, and includes request/response examples for:

- `POST /api/users` — user registration
- `POST /api/tasks` — task creation with priority
- `GET /api/tasks?priority=alta` — filtered task list
- `PATCH /api/tasks/:id/assign` — task assignment and unassignment
- `PATCH /api/tasks/:id/status` — status update

---

## Database

Replit provisions a PostgreSQL database automatically — no setup needed. Apply the schema with:

```bash
pnpm --filter @workspace/db run push
```

Environment variables (`DATABASE_URL`, `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`) are injected by Replit automatically.

---

## Base URL

```
http://localhost:80/api          # local / within Replit
https://<repl-domain>/api        # public preview
```

---

## Socket.IO — Real-time events

> **Important:** Connect Socket.IO clients **directly to the server port** (default `8080`
> in the Replit dev environment, set by the `PORT` environment variable). The dev proxy
> at port 80 handles `/api/*` HTTP traffic but does **not** forward the `/socket.io/`
> WebSocket/polling handshake.

```js
import { io } from "socket.io-client";

// In Replit dev: use the server port directly (PORT env var, typically 8080)
// In production: use the deployed URL (no port needed — the proxy is full-featured)
const socket = io("http://localhost:8080");

socket.on("taskCreated",       (task) => console.log("New task:", task));
socket.on("taskUpdated",       (task) => console.log("Updated:", task));
socket.on("taskAssigned",      (task) => console.log("Assigned:", task));
socket.on("taskStatusUpdated", (task) => console.log("Status changed:", task));
socket.on("taskDeleted",       ({ id, task }) => console.log("Deleted:", id));
```

| Event               | Trigger                   | Payload                     |
|---------------------|---------------------------|-----------------------------|
| `taskCreated`       | `POST /tasks`             | Full task object            |
| `taskUpdated`       | `PUT /tasks/:id`          | Updated task object         |
| `taskAssigned`      | `PATCH /tasks/:id/assign` | Task with new assignment    |
| `taskStatusUpdated` | `PATCH /tasks/:id/status` | Task with new status        |
| `taskDeleted`       | `DELETE /tasks/:id`       | `{ id, task }` object       |

---

## Database Schema

### `users` table

| Column       | Type                   | Notes                        |
|--------------|------------------------|------------------------------|
| `id`         | `SERIAL PRIMARY KEY`   | Auto-incremented integer     |
| `name`       | `TEXT NOT NULL`        |                              |
| `email`      | `TEXT NOT NULL UNIQUE` | Stored lowercase             |
| `created_at` | `TIMESTAMPTZ NOT NULL` | Set automatically            |

### `tasks` table

| Column             | Type                     | Notes                                              |
|--------------------|--------------------------|----------------------------------------------------|
| `id`               | `SERIAL PRIMARY KEY`     | Auto-incremented integer                           |
| `title`            | `TEXT NOT NULL`          |                                                    |
| `description`      | `TEXT NOT NULL`          |                                                    |
| `priority`         | `task_priority NOT NULL` | Enum: `baja`, `media`, `alta` (default `media`)    |
| `status`           | `task_status NOT NULL`   | Enum: `pendiente`, `en_progreso`, `completada`, `cancelada` (default `pendiente`) |
| `assigned_user_id` | `INTEGER` → FK `users.id`| Nullable; set to NULL if user is deleted           |
| `assigned_to`      | `TEXT`                   | Denormalised user name for fast reads              |
| `created_at`       | `TIMESTAMPTZ NOT NULL`   | Set automatically                                  |
| `updated_at`       | `TIMESTAMPTZ NOT NULL`   | Updated automatically on every write               |

---

## API Reference

### Health

| Method | Path          | Description                      |
|--------|---------------|----------------------------------|
| GET    | `/api/health` | Status, uptime, timestamp        |
| GET    | `/api/healthz`| Legacy alias — `{ status: 'ok' }`|

---

### Swagger UI

| Method | Path        | Description                    |
|--------|-------------|--------------------------------|
| GET    | `/api/docs` | Interactive Swagger UI         |

---

### Users

| Method | Path         | Description                                    |
|--------|--------------|------------------------------------------------|
| GET    | `/api/users` | List all users                                 |
| POST   | `/api/users` | Register a user (unique email, case-insensitive) |

**POST /api/users** — example:
```bash
curl -X POST http://localhost:80/api/users \
  -H "Content-Type: application/json" \
  -d '{"name":"Alexandra Thais","email":"alexandra@taskflow.com"}'
```

---

### Tasks

| Method | Path                       | Description                                 |
|--------|----------------------------|---------------------------------------------|
| GET    | `/api/tasks`               | List tasks (optional filters)               |
| GET    | `/api/tasks/:id`           | Get one task                                |
| POST   | `/api/tasks`               | Create a task                               |
| PUT    | `/api/tasks/:id`           | Full replacement (all fields required)      |
| PATCH  | `/api/tasks/:id/assign`    | Assign or unassign a user                   |
| PATCH  | `/api/tasks/:id/status`    | Update status only                          |
| DELETE | `/api/tasks/:id`           | Delete a task                               |

#### Query filters for `GET /api/tasks`

| Parameter       | Values                                              |
|-----------------|-----------------------------------------------------|
| `status`        | `pendiente`, `en_progreso`, `completada`, `cancelada`|
| `priority`      | `baja`, `media`, `alta`                             |
| `assignedUserId`| Integer user id                                     |

Filters combine with AND logic:

```bash
GET /api/tasks?status=pendiente
GET /api/tasks?priority=alta
GET /api/tasks?assignedUserId=1
GET /api/tasks?status=en_progreso&priority=alta
GET /api/tasks?assignedUserId=1&status=pendiente&priority=media
```

**POST /api/tasks** — examples:

```bash
# With alta priority
curl -X POST http://localhost:80/api/tasks \
  -H "Content-Type: application/json" \
  -d '{"title":"Diseñar base de datos TaskFlow","description":"Crear las tablas users y tasks en PostgreSQL","priority":"alta","status":"pendiente"}'

# With baja priority (defaults: status=pendiente, priority=media)
curl -X POST http://localhost:80/api/tasks \
  -H "Content-Type: application/json" \
  -d '{"title":"Update docs","description":"Refresh README","priority":"baja"}'
```

**PATCH /api/tasks/:id/assign** — examples:

```bash
# Assign
curl -X PATCH http://localhost:80/api/tasks/4/assign \
  -H "Content-Type: application/json" \
  -d '{"userId":"1"}'

# Unassign
curl -X PATCH http://localhost:80/api/tasks/4/assign \
  -H "Content-Type: application/json" \
  -d '{"userId":null}'
```

**PATCH /api/tasks/:id/status** — example:

```bash
curl -X PATCH http://localhost:80/api/tasks/4/status \
  -H "Content-Type: application/json" \
  -d '{"status":"en_progreso"}'
```

---

## Enum Values

### Task Priority

| Value  | Meaning  |
|--------|----------|
| `baja` | Low      |
| `media`| Medium (default) |
| `alta` | High     |

### Task Status

| Value         | Meaning     |
|---------------|-------------|
| `pendiente`   | Pending (default) |
| `en_progreso` | In progress |
| `completada`  | Completed   |
| `cancelada`   | Cancelled   |

---

## HTTP Status Codes

| Code | Meaning                                 |
|------|-----------------------------------------|
| 200  | OK                                      |
| 201  | Created                                 |
| 400  | Bad Request — validation error          |
| 404  | Not Found — task or user not found      |
| 409  | Conflict — duplicate email              |

---

## Error Response Format

```json
{
  "error": "Human-readable message",
  "requiredFields": ["title"],
  "allowedValues": ["baja", "media", "alta"]
}
```
