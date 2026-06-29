import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import swaggerUi from "swagger-ui-express";
import router from "./routes";
import { logger } from "./lib/logger";
import { openApiSpec } from "./openapi";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Swagger UI — interactive API docs at GET /api/docs
app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(openApiSpec, {
  customSiteTitle: "TaskFlow Solutions API",
}));

app.use("/api", router);

export default app;
