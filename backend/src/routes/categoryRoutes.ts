import { Router } from "express";
import type { AuthConfig } from "../config/auth.ts";
import { createCategoryController, listCategoriesController } from "../controllers/categoryController.ts";
import { authenticate } from "../middleware/authenticate.ts";
import { trustedOrigin } from "../middleware/trustedOrigin.ts";

export function createCategoryRouter(config: AuthConfig, clientOrigin: string): Router {
  const router = Router();
  router.use(authenticate(config), trustedOrigin(clientOrigin));
  router.get("/", listCategoriesController);
  router.post("/", createCategoryController);
  return router;
}
