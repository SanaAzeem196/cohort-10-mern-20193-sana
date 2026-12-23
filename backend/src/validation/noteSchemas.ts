import { z } from "zod";
import { NOTE_CONTENT_MAX_LENGTH, NOTE_TITLE_MAX_LENGTH } from "../models/Note.ts";

export const createNoteSchema = z.object({
  title: z.string().trim().min(1).max(NOTE_TITLE_MAX_LENGTH),
  content: z.string().max(NOTE_CONTENT_MAX_LENGTH)
}).strict();

export const updateNoteSchema = z.object({
  title: z.string().trim().min(1).max(NOTE_TITLE_MAX_LENGTH).optional(),
  content: z.string().max(NOTE_CONTENT_MAX_LENGTH).optional()
}).strict().refine(
  (input) => input.title !== undefined || input.content !== undefined,
  { message: "At least one of title or content is required" }
);

export type CreateNoteInput = z.infer<typeof createNoteSchema>;
export type UpdateNoteInput = z.infer<typeof updateNoteSchema>;
