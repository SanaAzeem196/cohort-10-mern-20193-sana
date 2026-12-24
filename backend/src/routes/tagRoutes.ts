import { Router } from "express";
import type { AuthConfig } from "../config/auth.ts";
import { listTagsController } from "../controllers/categoryController.ts";
import { authenticate } from "../middleware/authenticate.ts";

export function createTagRouter(config: AuthConfig): Router {
  const router = Router();
  router.use(authenticate(config));
  router.get("/", listTagsController);
  return router;
}
