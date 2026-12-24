import { Router } from "express";
import type { AuthConfig } from "../config/auth.ts";
import { listNotificationsController } from "../controllers/notificationController.ts";
import { authenticate } from "../middleware/authenticate.ts";

export function createNotificationRouter(config: AuthConfig): Router {
  const router = Router();
  router.use(authenticate(config));
  router.get("/", listNotificationsController);
  return router;
}
