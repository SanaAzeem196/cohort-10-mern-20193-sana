import { z } from "zod";
import { NOTE_CONTENT_MAX_LENGTH, NOTE_TITLE_MAX_LENGTH } from "../models/Note.ts";

export const objectIdSchema = z.string().regex(/^[0-9a-f]{24}$/i);
const tagSchema = z.string().trim().toLowerCase().min(1).max(30).regex(/^\S+$/u);
const noteMetadata = {
  category: objectIdSchema.nullable().optional(),
  tags: z.array(tagSchema).max(10).optional(),
  pinned: z.boolean().optional()
};

export const createNoteSchema = z.object({
  title: z.string().trim().min(1).max(NOTE_TITLE_MAX_LENGTH),
  content: z.string().max(NOTE_CONTENT_MAX_LENGTH),
  ...noteMetadata
}).strict();

export const updateNoteSchema = z.object({
  title: z.string().trim().min(1).max(NOTE_TITLE_MAX_LENGTH).optional(),
  content: z.string().max(NOTE_CONTENT_MAX_LENGTH).optional(),
  ...noteMetadata
}).strict().refine(
  (input) => Object.keys(input).length > 0,
  { message: "At least one note field is required" }
);

const positiveInteger = z.string().regex(/^[1-9]\d*$/).transform(Number)
  .pipe(z.number().int().min(1).max(Number.MAX_SAFE_INTEGER));

export const listNotesSchema = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.union([z.literal("none"), objectIdSchema]).optional(),
  tag: tagSchema.optional(),
  pinned: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
  sort: z.enum(["updated_desc", "updated_asc", "created_desc", "title_asc"]).default("updated_desc"),
  page: positiveInteger.default(1),
  limit: positiveInteger.pipe(z.number().max(100)).default(20)
}).strict().refine(
  (input) => Number.isSafeInteger((input.page - 1) * input.limit),
  { message: "Page offset is too large" }
);

export const pinNoteSchema = z.object({ pinned: z.boolean() }).strict();
export type CreateNoteInput = z.infer<typeof createNoteSchema>;
export type UpdateNoteInput = z.infer<typeof updateNoteSchema>;
export type ListNotesInput = z.infer<typeof listNotesSchema>;
