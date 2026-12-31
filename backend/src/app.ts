import cors from "cors";
import cookieParser from "cookie-parser";
import express from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { AuthConfig } from "./config/auth.ts";
import { errorHandler } from "./middleware/errorHandler.ts";
import { createAuthRouter } from "./routes/authRoutes.ts";
import { createNoteRouter } from "./routes/noteRoutes.ts";
import { createCategoryRouter } from "./routes/categoryRoutes.ts";
import { createTagRouter } from "./routes/tagRoutes.ts";
import { createUserRouter } from "./routes/userRoutes.ts";
import { createNotificationRouter } from "./routes/notificationRoutes.ts";
import { AppError } from "./utils/AppError.ts";
import { logger } from "./utils/logger.ts";

export function createApp(clientOrigin: string, authConfig: AuthConfig): express.Express {
  const app = express();

  app.use(pinoHttp({
    logger,
    wrapSerializers: false,
    serializers: {
      req: (req: IncomingMessage): { id: IncomingMessage["id"]; method: string | undefined } => ({
        id: req.id,
        method: req.method
      }),
      res: (res: ServerResponse): { statusCode: number } => ({ statusCode: res.statusCode }),
      err: (): { type: string } => ({ type: "RequestError" })
    },
    customLogLevel: (_req, res, error): "info" | "warn" | "error" =>
      error || res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info",
    customSuccessMessage: (): string => "HTTP request completed",
    customErrorMessage: (): string => "HTTP request failed"
  }));
  app.use(helmet());
  app.use(cors({ origin: clientOrigin, credentials: true }));
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());

  app.get("/api/health", (_req, res): void => {
    res.status(200).json({ success: true, data: { status: "ok" } });
  });

  app.use("/api/auth", createAuthRouter(authConfig, clientOrigin));
  app.use("/api/notes", createNoteRouter(authConfig, clientOrigin));
  app.use("/api/categories", createCategoryRouter(authConfig, clientOrigin));
  app.use("/api/tags", createTagRouter(authConfig));
  app.use("/api/users", createUserRouter(authConfig, clientOrigin));
  app.use("/api/notifications", createNotificationRouter(authConfig));

  app.use((_req, _res, next): void => {
    next(new AppError("Route not found", 404, "NOT_FOUND"));
  });
  app.use(errorHandler);

  return app;
}
