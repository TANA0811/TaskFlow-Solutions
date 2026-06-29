import { Server } from "socket.io";
import type { Server as HttpServer } from "node:http";
import { logger } from "./logger";

let _io: Server | null = null;

/**
 * Idempotent initialiser — safe to call multiple times (subsequent calls are
 * no-ops and return the existing instance). Must be called with the HTTP
 * server before any route handlers emit events.
 */
export function initIO(httpServer: HttpServer): Server {
  if (_io) return _io;

  _io = new Server(httpServer, {
    cors: { origin: "*", methods: ["GET", "POST"] },
  });

  _io.on("connection", (socket) => {
    logger.info({ socketId: socket.id }, "Socket.IO client connected");
    socket.on("disconnect", () => {
      logger.info({ socketId: socket.id }, "Socket.IO client disconnected");
    });
  });

  return _io;
}

/**
 * Returns the Socket.IO server instance. In environments where initIO was
 * never called (e.g. unit-test contexts), returns a no-op stub so that
 * route handlers don't throw.
 */
export function getIO(): Pick<Server, "emit"> {
  if (_io) return _io;

  // Graceful no-op stub — prevents 500s when IO is not initialised
  return {
    emit: (_event: string, ..._args: unknown[]) => false,
  };
}

/** Reset the singleton (useful for testing). */
export function resetIO(): void {
  _io = null;
}
