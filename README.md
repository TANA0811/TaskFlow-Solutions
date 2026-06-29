# TaskFlow Solutions — REST API

A collaborative task management REST API built with Node.js and Express. Data is stored **in-memory** (resets on server restart).

---

## Running the API

```bash
pnpm --filter @workspace/api-server run dev
```

The server listens on the port configured by the workflow (default `5000`), but all requests are proxied through port `80` at the `/api` prefix.

---

## Base URL

```
http://localhost:80/api
```

---

## Task Schema

| Field        | Type                | Description                                |
|--------------|---------------------|--------------------------------------------|
| `id`         | string              | Auto-generated unique identifier           |
| `title`      | string              | Task title (**required**)                  |
| `description`| string              | Task description (**required**)            |
| `status`     | string (enum)       | One of the allowed statuses (see below)    |
| `assignedTo` | string \| null      | Name or identifier of the assigned user    |
| `createdAt`  | ISO 8601 string     | Timestamp set automatically on creation    |

### Allowed Status Values

| Value        | Meaning           |
|--------------|-------------------|
| `pendiente`  | Pending           |
| `en_progreso`| In progress       |
| `completada` | Completed         |
| `cancelada`  | Cancelled         |

---

## Endpoints

### `GET /api/tasks`
Returns all tasks. Optionally filter by status.

**Query params:**
- `?status=pendiente` — filter by status

**Response `200`:**
```json
{
  "data": [...],
  "total": 2
}
```

---

### `GET /api/tasks/:id`
Returns a single task by ID.

**Response `200`:**
```json
{
  "data": {
    "id": "1",
    "title": "Design homepage",
    "description": "Create wireframes",
    "status": "pendiente",
    "assignedTo": null,
    "createdAt": "2024-01-15T10:00:00.000Z"
  }
}
```

**Response `404`** if task not found.

---

### `POST /api/tasks`
Creates a new task.

**Required body fields:** `title`, `description`
**Optional body fields:** `status` (defaults to `pendiente`), `assignedTo`

**Request body:**
```json
{
  "title": "Design homepage",
  "description": "Create wireframes for the main landing page",
  "status": "pendiente",
  "assignedTo": "Alice"
}
```

**Response `201`:**
```json
{
  "data": { ... },
  "message": "Task created successfully"
}
```

---

### `PUT /api/tasks/:id`
Full replacement of a task. **All fields required:** `title`, `description`, `status`.

**Request body:**
```json
{
  "title": "Design homepage",
  "description": "Updated description",
  "status": "en_progreso",
  "assignedTo": "Bob"
}
```

**Response `200`:**
```json
{
  "data": { ... },
  "message": "Task updated successfully"
}
```

---

### `PATCH /api/tasks/:id/assign`
Assigns or unassigns a task.

**Request body:**
```json
{ "assignedTo": "Alice" }
```
To unassign, send `null`:
```json
{ "assignedTo": null }
```

**Response `200`:**
```json
{
  "data": { ... },
  "message": "Task assigned to 'Alice' successfully"
}
```

---

### `PATCH /api/tasks/:id/status`
Updates only the task status.

**Request body:**
```json
{ "status": "completada" }
```

**Response `200`:**
```json
{
  "data": { ... },
  "message": "Task status updated successfully"
}
```

---

### `DELETE /api/tasks/:id`
Deletes a task by ID.

**Response `200`:**
```json
{
  "data": { ... },
  "message": "Task deleted successfully"
}
```

---

## HTTP Status Codes

| Code | Meaning                                  |
|------|------------------------------------------|
| 200  | OK — request succeeded                   |
| 201  | Created — new task created               |
| 400  | Bad Request — validation error           |
| 404  | Not Found — task does not exist          |

---

## Example cURL Commands

```bash
# List all tasks
curl http://localhost:80/api/tasks

# Filter by status
curl "http://localhost:80/api/tasks?status=pendiente"

# Create a task
curl -X POST http://localhost:80/api/tasks \
  -H "Content-Type: application/json" \
  -d '{"title":"Fix login bug","description":"Users cannot log in on mobile","assignedTo":"Alice"}'

# Get a task by ID
curl http://localhost:80/api/tasks/1

# Full update
curl -X PUT http://localhost:80/api/tasks/1 \
  -H "Content-Type: application/json" \
  -d '{"title":"Fix login bug","description":"Updated description","status":"en_progreso","assignedTo":"Bob"}'

# Assign a task
curl -X PATCH http://localhost:80/api/tasks/1/assign \
  -H "Content-Type: application/json" \
  -d '{"assignedTo":"Carol"}'

# Unassign a task
curl -X PATCH http://localhost:80/api/tasks/1/assign \
  -H "Content-Type: application/json" \
  -d '{"assignedTo":null}'

# Update status
curl -X PATCH http://localhost:80/api/tasks/1/status \
  -H "Content-Type: application/json" \
  -d '{"status":"completada"}'

# Delete a task
curl -X DELETE http://localhost:80/api/tasks/1
```

---

## Error Response Format

All errors return a consistent JSON shape:

```json
{
  "error": "Human-readable error message",
  "requiredFields": ["title"],        // present on 400 validation errors
  "allowedValues": ["pendiente", ...]  // present on invalid enum values
}
```
