# TaskFlow Solutions — REST API

A collaborative task management REST API built with Node.js, Express, and Socket.IO. Data is stored **in-memory** (resets on server restart).

---

## Running the API

```bash
pnpm --filter @workspace/api-server run dev
```

The server listens on the port configured by the workflow (default `5000`), but all requests are proxied through port `80` at the `/api` prefix.

---

## Running the tests

```bash
pnpm --filter @workspace/api-server run test
```

The test suite hits the live server at `http://localhost:80/api` and reports pass/fail for every endpoint.

---

## Base URL

```
http://localhost:80/api
```

---

## Socket.IO

The server broadcasts real-time events over Socket.IO whenever a task changes. Connect from any Socket.IO client:

```js
import { io } from "socket.io-client";
const socket = io("http://localhost:80");

socket.on("taskCreated",       (task) => console.log("New task:", task));
socket.on("taskUpdated",       (task) => console.log("Task updated:", task));
socket.on("taskAssigned",      (task) => console.log("Task assigned:", task));
socket.on("taskStatusUpdated", (task) => console.log("Status changed:", task));
socket.on("taskDeleted",       ({ id, task }) => console.log("Deleted:", id));
```

### Events

| Event               | Trigger                              | Payload                     |
|---------------------|--------------------------------------|-----------------------------|
| `taskCreated`       | `POST /tasks`                        | Full task object            |
| `taskUpdated`       | `PUT /tasks/:id`                     | Updated task object         |
| `taskAssigned`      | `PATCH /tasks/:id/assign`            | Task with new assignment    |
| `taskStatusUpdated` | `PATCH /tasks/:id/status`            | Task with new status        |
| `taskDeleted`       | `DELETE /tasks/:id`                  | `{ id, task }` object       |

---

## Task Schema

| Field           | Type            | Description                                          |
|-----------------|-----------------|------------------------------------------------------|
| `id`            | string          | Auto-generated unique identifier                     |
| `title`         | string          | Task title (**required**)                            |
| `description`   | string          | Task description (**required**)                      |
| `status`        | string (enum)   | One of the allowed statuses (see below)              |
| `assignedTo`    | string \| null  | User's name — set automatically when assigned by id  |
| `assignedUserId`| string \| null  | ID of the assigned registered user                   |
| `createdAt`     | ISO 8601 string | Timestamp set automatically on creation              |

### Allowed Status Values

| Value         | Meaning      |
|---------------|--------------|
| `pendiente`   | Pending      |
| `en_progreso` | In progress  |
| `completada`  | Completed    |
| `cancelada`   | Cancelled    |

---

## User Schema

| Field       | Type            | Description                          |
|-------------|-----------------|--------------------------------------|
| `id`        | string          | Auto-generated unique identifier     |
| `name`      | string          | Full name (**required**)             |
| `email`     | string          | Unique email address (**required**)  |
| `createdAt` | ISO 8601 string | Timestamp set on registration        |

---

## Endpoints

### Health

#### `GET /api/health`
Standard health check.

**Response `200`:**
```json
{ "status": "ok", "uptime": 123.4, "timestamp": "2024-01-15T10:00:00.000Z" }
```

#### `GET /api/healthz`
Legacy alias — same response shape minus `uptime` and `timestamp`.

---

### Users

#### `GET /api/users`
Returns all registered users.

**Response `200`:**
```json
{ "data": [...], "total": 2 }
```

---

#### `POST /api/users`
Registers a new user. Email must be unique (case-insensitive).

**Required body fields:** `name`, `email`

**Request body:**
```json
{ "name": "Alice", "email": "alice@example.com" }
```

**Response `201`:**
```json
{
  "data": {
    "id": "1",
    "name": "Alice",
    "email": "alice@example.com",
    "createdAt": "2024-01-15T10:00:00.000Z"
  },
  "message": "User registered successfully"
}
```

**Response `409`** if email already exists.
**Response `400`** if fields are missing or invalid.

---

### Tasks

#### `GET /api/tasks`
Returns all tasks. Optionally filter by status.

**Query params:**
- `?status=pendiente` — filter by status value

**Response `200`:**
```json
{ "data": [...], "total": 2 }
```

---

#### `GET /api/tasks/:id`
Returns a single task by ID.

**Response `200`:**
```json
{
  "data": {
    "id": "1",
    "title": "Fix login bug",
    "description": "Users cannot log in on mobile",
    "status": "pendiente",
    "assignedTo": "Alice",
    "assignedUserId": "1",
    "createdAt": "2024-01-15T10:00:00.000Z"
  }
}
```

**Response `404`** if task not found.

---

#### `POST /api/tasks`
Creates a new task. Emits `taskCreated` over Socket.IO.

**Required body fields:** `title`, `description`
**Optional:** `status` (defaults to `pendiente`), `assignedTo` (free-form string)

**Request body:**
```json
{
  "title": "Fix login bug",
  "description": "Users cannot log in on mobile",
  "status": "pendiente"
}
```

**Response `201`:**
```json
{ "data": { ... }, "message": "Task created successfully" }
```

---

#### `PUT /api/tasks/:id`
Full replacement of a task. Emits `taskUpdated` over Socket.IO.
**All fields required:** `title`, `description`, `status`.

**Request body:**
```json
{
  "title": "Fix login bug",
  "description": "Updated description",
  "status": "en_progreso"
}
```

**Response `200`:**
```json
{ "data": { ... }, "message": "Task updated successfully" }
```

---

#### `PATCH /api/tasks/:id/assign`
Assigns a task to a registered user by `userId`. Emits `taskAssigned` over Socket.IO.
Send `null` to unassign.

**Required body field:** `userId`

**Request body (assign):**
```json
{ "userId": "1" }
```

**Request body (unassign):**
```json
{ "userId": null }
```

**Response `200`:**
```json
{
  "data": {
    "id": "1",
    "assignedTo": "Alice",
    "assignedUserId": "1",
    ...
  },
  "message": "Task assigned to 'Alice' successfully"
}
```

**Response `404`** if task or user is not found.
**Response `400`** if `userId` is missing or invalid type.

---

#### `PATCH /api/tasks/:id/status`
Updates only the task status. Emits `taskStatusUpdated` over Socket.IO.

**Required body field:** `status`

**Request body:**
```json
{ "status": "completada" }
```

**Response `200`:**
```json
{ "data": { ... }, "message": "Task status updated successfully" }
```

---

#### `DELETE /api/tasks/:id`
Deletes a task. Emits `taskDeleted` over Socket.IO.

**Response `200`:**
```json
{ "data": { ... }, "message": "Task deleted successfully" }
```

---

## HTTP Status Codes

| Code | Meaning                                         |
|------|-------------------------------------------------|
| 200  | OK — request succeeded                          |
| 201  | Created — resource created                      |
| 400  | Bad Request — validation error                  |
| 404  | Not Found — task or user does not exist         |
| 409  | Conflict — duplicate email                      |

---

## Error Response Format

All errors return a consistent JSON shape:

```json
{
  "error": "Human-readable error message",
  "requiredFields": ["title"],         // present on 400 validation errors
  "allowedValues": ["pendiente", ...]  // present on invalid enum values
}
```

---

## Example cURL Commands

### Users

```bash
# Register a user
curl -X POST http://localhost:80/api/users \
  -H "Content-Type: application/json" \
  -d '{"name":"Alice","email":"alice@example.com"}'

# List all users
curl http://localhost:80/api/users
```

### Tasks

```bash
# List all tasks
curl http://localhost:80/api/tasks

# Filter by status
curl "http://localhost:80/api/tasks?status=pendiente"

# Create a task
curl -X POST http://localhost:80/api/tasks \
  -H "Content-Type: application/json" \
  -d '{"title":"Fix login bug","description":"Users cannot log in on mobile"}'

# Assign task to registered user (use the user id from POST /users)
curl -X PATCH http://localhost:80/api/tasks/1/assign \
  -H "Content-Type: application/json" \
  -d '{"userId":"1"}'

# Unassign
curl -X PATCH http://localhost:80/api/tasks/1/assign \
  -H "Content-Type: application/json" \
  -d '{"userId":null}'

# Update status
curl -X PATCH http://localhost:80/api/tasks/1/status \
  -H "Content-Type: application/json" \
  -d '{"status":"completada"}'

# Full update
curl -X PUT http://localhost:80/api/tasks/1 \
  -H "Content-Type: application/json" \
  -d '{"title":"Fix login bug","description":"Updated","status":"en_progreso"}'

# Delete a task
curl -X DELETE http://localhost:80/api/tasks/1

# Health check
curl http://localhost:80/api/health
```
