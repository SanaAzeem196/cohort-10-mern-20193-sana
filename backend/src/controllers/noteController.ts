import type { RequestHandler } from "express";
import {
  createNote,
  deleteNote,
  getNote,
  listNotes,
  pinNote,
  updateNote
} from "../services/noteService.ts";
import { AppError } from "../utils/AppError.ts";
import { authenticatedOwnerId } from "../utils/authenticatedOwnerId.ts";
import { createNoteSchema, listNotesSchema, pinNoteSchema, updateNoteSchema } from "../validation/noteSchemas.ts";

function noteIdParam(req: Parameters<RequestHandler>[0]): string {
  if (typeof req.params.id !== "string") {
    throw new AppError("Note not found", 404, "NOTE_NOT_FOUND");
  }
  return req.params.id;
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
    res.status(200).json({ success: true, data: { message: "Note deleted" } });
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
