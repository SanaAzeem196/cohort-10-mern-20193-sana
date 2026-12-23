import { Router } from "express";
import type { AuthConfig } from "../config/auth.ts";
import {
  createNoteController,
  deleteNoteController,
  getNoteController,
  listNotesController,
  updateNoteController
} from "../controllers/noteController.ts";
import { authenticate } from "../middleware/authenticate.ts";

export function createNoteRouter(config: AuthConfig, clientOrigin: string): Router {
  const router = Router();

  router.use(authenticate(config));
  router.use((req, res, next): void => {
    const origin = req.get("Origin");
    if (req.method !== "GET" && origin && origin !== clientOrigin) {
      res.status(403).json({ success: false, error: { message: "Origin not allowed", code: "FORBIDDEN" } });
      return;
    }
    next();
  });

  router.get("/", listNotesController);
  router.post("/", createNoteController);
  router.get("/:id", getNoteController);
  router.put("/:id", updateNoteController);
  router.delete("/:id", deleteNoteController);
  return router;
}
