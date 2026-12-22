import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import type { AuthConfig } from "../config/auth.ts";
import { login, logout, me, register } from "../controllers/authController.ts";
import { authenticate } from "../middleware/authenticate.ts";

export function createAuthRouter(config: AuthConfig, clientOrigin: string): Router {
  const router = Router();
  const authRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, error: { message: "Too many attempts, try again later", code: "RATE_LIMITED" } }
  });

  router.use((req, res, next): void => {
    const origin = req.get("Origin");
    if (req.method !== "GET" && origin && origin !== clientOrigin) {
      res.status(403).json({ success: false, error: { message: "Origin not allowed", code: "FORBIDDEN" } });
      return;
    }
    next();
  });
  router.post("/register", authRateLimit, register(config));
  router.post("/login", authRateLimit, login(config));
  router.post("/logout", authenticate(config), logout(config));
  router.get("/me", authenticate(config), me);
  return router;
}
