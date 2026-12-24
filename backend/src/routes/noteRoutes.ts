import { Router } from "express";
import type { AuthConfig } from "../config/auth.ts";
import {
  createNoteController,
  deleteNoteController,
  getNoteController,
  listNotesController,
  updateNoteController,
  pinNoteController
} from "../controllers/noteController.ts";
import { authenticate } from "../middleware/authenticate.ts";
import { trustedOrigin } from "../middleware/trustedOrigin.ts";

export function createNoteRouter(config: AuthConfig, clientOrigin: string): Router {
  const router = Router();

  router.use(authenticate(config));
  router.use(trustedOrigin(clientOrigin));

  router.get("/", listNotesController);
  router.post("/", createNoteController);
  router.patch("/:id/pin", pinNoteController);
  router.get("/:id", getNoteController);
  router.put("/:id", updateNoteController);
  router.delete("/:id", deleteNoteController);
  return router;
}
