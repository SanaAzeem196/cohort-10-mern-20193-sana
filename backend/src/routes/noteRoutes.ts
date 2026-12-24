import { Router } from "express";
import type { AuthConfig } from "../config/auth.ts";
import {
  createNoteController,
  deleteNoteController,
  emptyTrashController,
  getNoteController,
  listNotesController,
  listTrashController,
  permanentlyDeleteNoteController,
  restoreAllNotesController,
  restoreNoteController,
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
  router.get("/trash", listTrashController);
  router.post("/trash/restore-all", restoreAllNotesController);
  router.delete("/trash", emptyTrashController);
  router.post("/:id/restore", restoreNoteController);
  router.delete("/:id/permanent", permanentlyDeleteNoteController);
  router.patch("/:id/pin", pinNoteController);
  router.get("/:id", getNoteController);
  router.put("/:id", updateNoteController);
  router.delete("/:id", deleteNoteController);
  return router;
}
