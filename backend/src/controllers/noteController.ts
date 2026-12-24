import type { RequestHandler } from "express";
import {
  createNote,
  deleteNote,
  emptyTrash,
  getNote,
  listNotes,
  listTrash,
  permanentlyDeleteNote,
  pinNote,
  restoreAllNotes,
  restoreNote,
  updateNote
} from "../services/noteService.ts";
import { AppError } from "../utils/AppError.ts";
import { authenticatedOwnerId } from "../utils/authenticatedOwnerId.ts";
import { createNoteSchema, listNotesSchema, objectIdSchema, pinNoteSchema, updateNoteSchema } from "../validation/noteSchemas.ts";

function noteIdParam(req: Parameters<RequestHandler>[0]): string {
  const result = objectIdSchema.safeParse(req.params.id);
  if (!result.success) {
    throw new AppError("Note not found", 404, "INVALID_NOTE_ID");
  }
  return result.data;
}

export const listNotesController: RequestHandler = async (req, res, next): Promise<void> => {
  try {
    const ownerId = authenticatedOwnerId(req);
    const result = listNotesSchema.safeParse(req.query);
    if (!result.success) {
      throw new AppError("Invalid notes query", 400, "VALIDATION_ERROR");
    }
    const { notes, meta } = await listNotes(ownerId, result.data);
    res.status(200).json({ success: true, data: notes, meta });
  } catch (error: unknown) {
    next(error);
  }
};

export const createNoteController: RequestHandler = async (req, res, next): Promise<void> => {
  try {
    const ownerId = authenticatedOwnerId(req);
    const result = createNoteSchema.safeParse(req.body);
    if (!result.success) {
      throw new AppError("Invalid note data", 400, "VALIDATION_ERROR");
    }
    const note = await createNote(ownerId, result.data);
    res.status(201).json({ success: true, data: note });
  } catch (error: unknown) {
    next(error);
  }
};

export const getNoteController: RequestHandler = async (req, res, next): Promise<void> => {
  try {
    const ownerId = authenticatedOwnerId(req);
    const note = await getNote(ownerId, noteIdParam(req));
    res.status(200).json({ success: true, data: note });
  } catch (error: unknown) {
    next(error);
  }
};

export const updateNoteController: RequestHandler = async (req, res, next): Promise<void> => {
  try {
    const ownerId = authenticatedOwnerId(req);
    const result = updateNoteSchema.safeParse(req.body);
    if (!result.success) {
      throw new AppError("Invalid note data", 400, "VALIDATION_ERROR");
    }
    const note = await updateNote(ownerId, noteIdParam(req), result.data);
    res.status(200).json({ success: true, data: note });
  } catch (error: unknown) {
    next(error);
  }
};

export const deleteNoteController: RequestHandler = async (req, res, next): Promise<void> => {
  try {
    const ownerId = authenticatedOwnerId(req);
    await deleteNote(ownerId, noteIdParam(req));
    res.status(200).json({ success: true, data: { message: "Note moved to Trash" } });
  } catch (error: unknown) {
    next(error);
  }
};

export const listTrashController: RequestHandler = async (req, res, next): Promise<void> => {
  try {
    const notes = await listTrash(authenticatedOwnerId(req));
    res.status(200).json({ success: true, data: notes });
  } catch (error: unknown) {
    next(error);
  }
};

export const restoreNoteController: RequestHandler = async (req, res, next): Promise<void> => {
  try {
    const note = await restoreNote(authenticatedOwnerId(req), noteIdParam(req));
    res.status(200).json({ success: true, data: note });
  } catch (error: unknown) {
    next(error);
  }
};

export const permanentlyDeleteNoteController: RequestHandler = async (req, res, next): Promise<void> => {
  try {
    await permanentlyDeleteNote(authenticatedOwnerId(req), noteIdParam(req));
    res.status(200).json({ success: true, data: { message: "Note permanently deleted" } });
  } catch (error: unknown) {
    next(error);
  }
};

export const restoreAllNotesController: RequestHandler = async (req, res, next): Promise<void> => {
  try {
    const restoredCount = await restoreAllNotes(authenticatedOwnerId(req));
    res.status(200).json({ success: true, data: { restoredCount } });
  } catch (error: unknown) {
    next(error);
  }
};

export const emptyTrashController: RequestHandler = async (req, res, next): Promise<void> => {
  try {
    const deletedCount = await emptyTrash(authenticatedOwnerId(req));
    res.status(200).json({ success: true, data: { deletedCount } });
  } catch (error: unknown) {
    next(error);
  }
};

export const pinNoteController: RequestHandler = async (req, res, next): Promise<void> => {
  try {
    const ownerId = authenticatedOwnerId(req);
    const result = pinNoteSchema.safeParse(req.body);
    if (!result.success) {
      throw new AppError("Invalid pin data", 400, "VALIDATION_ERROR");
    }
    const note = await pinNote(ownerId, noteIdParam(req), result.data.pinned);
    res.status(200).json({ success: true, data: note });
  } catch (error: unknown) {
    next(error);
  }
};
