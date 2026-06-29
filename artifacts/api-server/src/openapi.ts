/**
 * TaskFlow Solutions — OpenAPI 3.0 specification.
 * Imported by app.ts to power swagger-ui-express at GET /api/docs.
 */
export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "TaskFlow Solutions API",
    version: "1.0.0",
    description:
      "REST API for collaborative task management. Supports real-time Socket.IO events and persistent PostgreSQL storage.",
    contact: { name: "TaskFlow Solutions" },
  },
  servers: [{ url: "/api", description: "API base path" }],

  // ── Reusable components ──────────────────────────────────────────────────
  components: {
    schemas: {
      // ─ Enums ─
      TaskStatus: {
        type: "string",
        enum: ["pendiente", "en_progreso", "completada", "cancelada"],
        example: "pendiente",
        description:
          "Task lifecycle status: `pendiente` (pending), `en_progreso` (in progress), `completada` (completed), `cancelada` (cancelled).",
      },
      TaskPriority: {
        type: "string",
        enum: ["baja", "media", "alta"],
        example: "media",
        description:
          "Task urgency: `baja` (low), `media` (medium, default), `alta` (high).",
      },

      // ─ User ─
      User: {
        type: "object",
        properties: {
          id: { type: "integer", example: 1 },
          name: { type: "string", example: "Alexandra Thais" },
          email: {
            type: "string",
            format: "email",
            example: "alexandra@taskflow.com",
          },
          createdAt: {
            type: "string",
            format: "date-time",
            example: "2024-01-15T10:00:00.000Z",
          },
        },
        required: ["id", "name", "email", "createdAt"],
      },
      CreateUserBody: {
        type: "object",
        required: ["name", "email"],
        properties: {
          name: { type: "string", example: "Alexandra Thais" },
          email: {
            type: "string",
            format: "email",
            example: "alexandra@taskflow.com",
          },
        },
      },

      // ─ Task ─
      Task: {
        type: "object",
        properties: {
          id: { type: "integer", example: 4 },
          title: {
            type: "string",
            example: "Diseñar base de datos TaskFlow",
          },
          description: {
            type: "string",
            example: "Crear las tablas users y tasks en PostgreSQL",
          },
          priority: { $ref: "#/components/schemas/TaskPriority" },
          status: { $ref: "#/components/schemas/TaskStatus" },
          assignedUserId: {
            type: "integer",
            nullable: true,
            example: 1,
          },
          assignedTo: {
            type: "string",
            nullable: true,
            example: "Alexandra Thais",
          },
          createdAt: {
            type: "string",
            format: "date-time",
            example: "2024-01-15T10:00:00.000Z",
          },
          updatedAt: {
            type: "string",
            format: "date-time",
            example: "2024-01-15T11:30:00.000Z",
          },
        },
        required: [
          "id",
          "title",
          "description",
          "priority",
          "status",
          "assignedUserId",
          "assignedTo",
          "createdAt",
          "updatedAt",
        ],
      },
      CreateTaskBody: {
        type: "object",
        required: ["title", "description"],
        properties: {
          title: {
            type: "string",
            example: "Diseñar base de datos TaskFlow",
          },
          description: {
            type: "string",
            example: "Crear las tablas users y tasks en PostgreSQL",
          },
          priority: {
            $ref: "#/components/schemas/TaskPriority",
            description: "Defaults to `media` if omitted.",
          },
          status: {
            $ref: "#/components/schemas/TaskStatus",
            description: "Defaults to `pendiente` if omitted.",
          },
          assignedTo: {
            type: "string",
            nullable: true,
            example: "Alexandra Thais",
            description:
              "Free-form name. Use PATCH /tasks/:id/assign to link a registered user.",
          },
        },
      },
      UpdateTaskBody: {
        type: "object",
        required: ["title", "description", "status", "priority"],
        properties: {
          title: { type: "string", example: "Diseñar base de datos (v2)" },
          description: {
            type: "string",
            example: "Tablas users y tasks con índices",
          },
          status: { $ref: "#/components/schemas/TaskStatus" },
          priority: { $ref: "#/components/schemas/TaskPriority" },
          assignedTo: { type: "string", nullable: true, example: null },
        },
      },
      AssignTaskBody: {
        type: "object",
        required: ["userId"],
        properties: {
          userId: {
            type: "string",
            nullable: true,
            example: "1",
            description:
              "String representation of the user id. Pass `null` to unassign.",
          },
        },
      },
      UpdateStatusBody: {
        type: "object",
        required: ["status"],
        properties: {
          status: { $ref: "#/components/schemas/TaskStatus" },
        },
      },

      // ─ Generic responses ─
      ErrorResponse: {
        type: "object",
        properties: {
          error: { type: "string", example: "Missing or invalid field: title" },
          requiredFields: {
            type: "array",
            items: { type: "string" },
            example: ["title"],
          },
          allowedValues: {
            type: "array",
            items: { type: "string" },
            example: ["baja", "media", "alta"],
          },
        },
      },
    },

    // ── Reusable responses ───────────────────────────────────────────────
    responses: {
      NotFound: {
        description: "Resource not found.",
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ErrorResponse" },
            example: { error: "Task with id '999' not found" },
          },
        },
      },
      BadRequest: {
        description: "Validation error.",
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ErrorResponse" },
          },
        },
      },
      Conflict: {
        description: "Conflict — duplicate resource.",
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ErrorResponse" },
            example: {
              error: "A user with email 'alex@taskflow.com' already exists",
            },
          },
        },
      },
    },
  },

  // ── Tags ────────────────────────────────────────────────────────────────
  tags: [
    { name: "Health", description: "API health checks" },
    { name: "Users", description: "User registration and listing" },
    { name: "Tasks", description: "Task CRUD, filters, assignment, and status" },
  ],

  // ── Paths ────────────────────────────────────────────────────────────────
  paths: {
    // ─ Health ─
    "/health": {
      get: {
        tags: ["Health"],
        summary: "Health check",
        description: "Returns API status, uptime (seconds), and current timestamp.",
        responses: {
          "200": {
            description: "API is healthy.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    status: { type: "string", example: "ok" },
                    uptime: { type: "number", example: 42.1 },
                    timestamp: {
                      type: "string",
                      format: "date-time",
                      example: "2024-01-15T10:00:00.000Z",
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    "/healthz": {
      get: {
        tags: ["Health"],
        summary: "Health check (legacy alias)",
        description: "Legacy alias for `/health`. Returns `{ status: 'ok' }`.",
        responses: {
          "200": {
            description: "API is healthy.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: { status: { type: "string", example: "ok" } },
                },
              },
            },
          },
        },
      },
    },

    // ─ Users ─
    "/users": {
      get: {
        tags: ["Users"],
        summary: "List all users",
        description: "Returns all registered users ordered by id.",
        responses: {
          "200": {
            description: "List of users.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: {
                      type: "array",
                      items: { $ref: "#/components/schemas/User" },
                    },
                    total: { type: "integer", example: 2 },
                  },
                },
                example: {
                  data: [
                    {
                      id: 1,
                      name: "Alexandra Thais",
                      email: "alexandra@taskflow.com",
                      createdAt: "2024-01-15T10:00:00.000Z",
                    },
                    {
                      id: 2,
                      name: "Carlos Ruiz",
                      email: "carlos@taskflow.com",
                      createdAt: "2024-01-15T11:00:00.000Z",
                    },
                  ],
                  total: 2,
                },
              },
            },
          },
        },
      },
      post: {
        tags: ["Users"],
        summary: "Register a new user",
        description:
          "Creates a user. Email is stored lowercase and must be unique (case-insensitive).",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/CreateUserBody" },
              examples: {
                basic: {
                  summary: "Register Alexandra",
                  value: {
                    name: "Alexandra Thais",
                    email: "alexandra@taskflow.com",
                  },
                },
                second: {
                  summary: "Register Carlos",
                  value: { name: "Carlos Ruiz", email: "carlos@taskflow.com" },
                },
              },
            },
          },
        },
        responses: {
          "201": {
            description: "User created.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: { $ref: "#/components/schemas/User" },
                    message: {
                      type: "string",
                      example: "User registered successfully",
                    },
                  },
                },
                example: {
                  data: {
                    id: 1,
                    name: "Alexandra Thais",
                    email: "alexandra@taskflow.com",
                    createdAt: "2024-01-15T10:00:00.000Z",
                  },
                  message: "User registered successfully",
                },
              },
            },
          },
          "400": { $ref: "#/components/responses/BadRequest" },
          "409": { $ref: "#/components/responses/Conflict" },
        },
      },
    },

    // ─ Tasks ─
    "/tasks": {
      get: {
        tags: ["Tasks"],
        summary: "List tasks (with optional filters)",
        description:
          "Returns all tasks. All three query filters are optional and can be combined freely (AND logic).",
        parameters: [
          {
            name: "status",
            in: "query",
            required: false,
            description: "Filter by task status.",
            schema: { $ref: "#/components/schemas/TaskStatus" },
            example: "en_progreso",
          },
          {
            name: "priority",
            in: "query",
            required: false,
            description: "Filter by task priority.",
            schema: { $ref: "#/components/schemas/TaskPriority" },
            example: "alta",
          },
          {
            name: "assignedUserId",
            in: "query",
            required: false,
            description: "Filter by the id of the assigned user.",
            schema: { type: "integer" },
            example: 1,
          },
        ],
        responses: {
          "200": {
            description: "Filtered list of tasks.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: {
                      type: "array",
                      items: { $ref: "#/components/schemas/Task" },
                    },
                    total: { type: "integer", example: 1 },
                  },
                },
                examples: {
                  all: {
                    summary: "GET /api/tasks — all tasks",
                    value: {
                      data: [
                        {
                          id: 4,
                          title: "Diseñar base de datos TaskFlow",
                          description:
                            "Crear las tablas users y tasks en PostgreSQL",
                          priority: "alta",
                          status: "pendiente",
                          assignedUserId: null,
                          assignedTo: null,
                          createdAt: "2024-01-15T10:00:00.000Z",
                          updatedAt: "2024-01-15T10:00:00.000Z",
                        },
                      ],
                      total: 1,
                    },
                  },
                  filteredByPriority: {
                    summary: "GET /api/tasks?priority=alta",
                    value: {
                      data: [
                        {
                          id: 4,
                          title: "Diseñar base de datos TaskFlow",
                          description:
                            "Crear las tablas users y tasks en PostgreSQL",
                          priority: "alta",
                          status: "pendiente",
                          assignedUserId: null,
                          assignedTo: null,
                          createdAt: "2024-01-15T10:00:00.000Z",
                          updatedAt: "2024-01-15T10:00:00.000Z",
                        },
                      ],
                      total: 1,
                    },
                  },
                },
              },
            },
          },
          "400": { $ref: "#/components/responses/BadRequest" },
        },
      },
      post: {
        tags: ["Tasks"],
        summary: "Create a new task",
        description:
          "Creates a task. `priority` defaults to `media`; `status` defaults to `pendiente`. Emits **taskCreated** Socket.IO event.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/CreateTaskBody" },
              examples: {
                minimal: {
                  summary: "Minimal — only required fields",
                  value: {
                    title: "Fix login bug",
                    description: "Users cannot log in on mobile",
                  },
                },
                withPriorityAlta: {
                  summary: "High priority in-progress task",
                  value: {
                    title: "Diseñar base de datos TaskFlow",
                    description:
                      "Crear las tablas users y tasks en PostgreSQL",
                    priority: "alta",
                    status: "pendiente",
                  },
                },
                withPriorityBaja: {
                  summary: "Low priority task",
                  value: {
                    title: "Update changelog",
                    description: "Add release notes for v1.1",
                    priority: "baja",
                  },
                },
              },
            },
          },
        },
        responses: {
          "201": {
            description: "Task created. Socket.IO event `taskCreated` emitted.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: { $ref: "#/components/schemas/Task" },
                    message: {
                      type: "string",
                      example: "Task created successfully",
                    },
                  },
                },
                example: {
                  data: {
                    id: 4,
                    title: "Diseñar base de datos TaskFlow",
                    description:
                      "Crear las tablas users y tasks en PostgreSQL",
                    priority: "alta",
                    status: "pendiente",
                    assignedUserId: null,
                    assignedTo: null,
                    createdAt: "2024-01-15T10:00:00.000Z",
                    updatedAt: "2024-01-15T10:00:00.000Z",
                  },
                  message: "Task created successfully",
                },
              },
            },
          },
          "400": { $ref: "#/components/responses/BadRequest" },
        },
      },
    },
    "/tasks/{id}": {
      parameters: [
        {
          name: "id",
          in: "path",
          required: true,
          description: "Task id (integer).",
          schema: { type: "integer" },
          example: 4,
        },
      ],
      get: {
        tags: ["Tasks"],
        summary: "Get a single task",
        responses: {
          "200": {
            description: "Task found.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: { data: { $ref: "#/components/schemas/Task" } },
                },
              },
            },
          },
          "404": { $ref: "#/components/responses/NotFound" },
        },
      },
      put: {
        tags: ["Tasks"],
        summary: "Replace a task (full update)",
        description:
          "All four body fields are required. Clears `assignedUserId` — use PATCH /assign to re-link a user. Emits **taskUpdated** Socket.IO event.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/UpdateTaskBody" },
              example: {
                title: "Diseñar base de datos (v2)",
                description: "Tablas users y tasks con índices",
                status: "en_progreso",
                priority: "alta",
              },
            },
          },
        },
        responses: {
          "200": {
            description:
              "Task replaced. Socket.IO event `taskUpdated` emitted.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: { $ref: "#/components/schemas/Task" },
                    message: {
                      type: "string",
                      example: "Task updated successfully",
                    },
                  },
                },
              },
            },
          },
          "400": { $ref: "#/components/responses/BadRequest" },
          "404": { $ref: "#/components/responses/NotFound" },
        },
      },
      delete: {
        tags: ["Tasks"],
        summary: "Delete a task",
        description: "Permanently deletes a task. Emits **taskDeleted** Socket.IO event.",
        responses: {
          "200": {
            description: "Task deleted. Socket.IO event `taskDeleted` emitted.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: { $ref: "#/components/schemas/Task" },
                    message: {
                      type: "string",
                      example: "Task deleted successfully",
                    },
                  },
                },
              },
            },
          },
          "404": { $ref: "#/components/responses/NotFound" },
        },
      },
    },
    "/tasks/{id}/assign": {
      parameters: [
        {
          name: "id",
          in: "path",
          required: true,
          schema: { type: "integer" },
          example: 4,
        },
      ],
      patch: {
        tags: ["Tasks"],
        summary: "Assign or unassign a task",
        description:
          "Links a registered user to a task by their id. Sets both `assignedUserId` and `assignedTo` (the user's name). Send `null` to unassign. Emits **taskAssigned** Socket.IO event.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AssignTaskBody" },
              examples: {
                assign: {
                  summary: "Assign to user id 1",
                  value: { userId: "1" },
                },
                unassign: {
                  summary: "Unassign",
                  value: { userId: null },
                },
              },
            },
          },
        },
        responses: {
          "200": {
            description:
              "Task assigned. Socket.IO event `taskAssigned` emitted.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: { $ref: "#/components/schemas/Task" },
                    message: {
                      type: "string",
                      example: "Task assigned to 'Alexandra Thais' successfully",
                    },
                  },
                },
                examples: {
                  assigned: {
                    summary: "Assigned successfully",
                    value: {
                      data: {
                        id: 4,
                        title: "Diseñar base de datos TaskFlow",
                        description:
                          "Crear las tablas users y tasks en PostgreSQL",
                        priority: "alta",
                        status: "pendiente",
                        assignedUserId: 1,
                        assignedTo: "Alexandra Thais",
                        createdAt: "2024-01-15T10:00:00.000Z",
                        updatedAt: "2024-01-15T11:00:00.000Z",
                      },
                      message: "Task assigned to 'Alexandra Thais' successfully",
                    },
                  },
                  unassigned: {
                    summary: "Unassigned successfully",
                    value: {
                      data: {
                        id: 4,
                        title: "Diseñar base de datos TaskFlow",
                        description:
                          "Crear las tablas users y tasks en PostgreSQL",
                        priority: "alta",
                        status: "pendiente",
                        assignedUserId: null,
                        assignedTo: null,
                        createdAt: "2024-01-15T10:00:00.000Z",
                        updatedAt: "2024-01-15T11:30:00.000Z",
                      },
                      message: "Task unassigned successfully",
                    },
                  },
                },
              },
            },
          },
          "400": { $ref: "#/components/responses/BadRequest" },
          "404": { $ref: "#/components/responses/NotFound" },
        },
      },
    },
    "/tasks/{id}/status": {
      parameters: [
        {
          name: "id",
          in: "path",
          required: true,
          schema: { type: "integer" },
          example: 4,
        },
      ],
      patch: {
        tags: ["Tasks"],
        summary: "Update task status",
        description:
          "Updates only the status field. Preserves all other fields including priority and assignment. Emits **taskStatusUpdated** Socket.IO event.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/UpdateStatusBody" },
              examples: {
                enProgreso: {
                  summary: "Mark as in-progress",
                  value: { status: "en_progreso" },
                },
                completada: {
                  summary: "Mark as completed",
                  value: { status: "completada" },
                },
                cancelada: {
                  summary: "Mark as cancelled",
                  value: { status: "cancelada" },
                },
              },
            },
          },
        },
        responses: {
          "200": {
            description:
              "Status updated. Socket.IO event `taskStatusUpdated` emitted.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: { $ref: "#/components/schemas/Task" },
                    message: {
                      type: "string",
                      example: "Task status updated successfully",
                    },
                  },
                },
                example: {
                  data: {
                    id: 4,
                    title: "Diseñar base de datos TaskFlow",
                    description:
                      "Crear las tablas users y tasks en PostgreSQL",
                    priority: "alta",
                    status: "en_progreso",
                    assignedUserId: 1,
                    assignedTo: "Alexandra Thais",
                    createdAt: "2024-01-15T10:00:00.000Z",
                    updatedAt: "2024-01-15T11:45:00.000Z",
                  },
                  message: "Task status updated successfully",
                },
              },
            },
          },
          "400": { $ref: "#/components/responses/BadRequest" },
          "404": { $ref: "#/components/responses/NotFound" },
        },
      },
    },
  },
};
