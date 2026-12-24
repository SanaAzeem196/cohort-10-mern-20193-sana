import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import type { AuthConfig } from "../config/auth.ts";
import {
  changePasswordController, profileStatsController, removeAvatarController, setAvatarController, updateProfileController
} from "../controllers/userController.ts";
import { authenticate } from "../middleware/authenticate.ts";
import { trustedOrigin } from "../middleware/trustedOrigin.ts";

export function createUserRouter(config: AuthConfig, clientOrigin: string): Router {
  const router = Router();
  const passwordRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, error: { message: "Too many attempts, try again later", code: "RATE_LIMITED" } }
  });
  router.use(authenticate(config), trustedOrigin(clientOrigin));
  router.put("/me", updateProfileController);
  router.get("/me/stats", profileStatsController);
  router.put("/me/password", passwordRateLimit, changePasswordController);
  router.put("/me/avatar", setAvatarController);
  router.delete("/me/avatar", removeAvatarController);
  return router;
}
