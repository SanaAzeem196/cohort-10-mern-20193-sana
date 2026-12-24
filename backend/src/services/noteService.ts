import mongoose, { type HydratedDocument } from "mongoose";
import { Note, NOTE_VISIBLE_TEXT_MAX_LENGTH, type INote } from "../models/Note.ts";
import { extractNoteText, sanitizeNoteContent } from "../utils/noteSanitizer.ts";
import { AppError } from "../utils/AppError.ts";
import type { CreateNoteInput, UpdateNoteInput } from "../validation/noteSchemas.ts";

export type NoteDocument = HydratedDocument<INote>;
const characterSegmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

function prepareContent(input: string): { content: string; contentText: string } {
  const content = sanitizeNoteContent(input);
  const contentText = extractNoteText(content);
  let characters = 0;
  for (const _segment of characterSegmenter.segment(contentText)) {
    characters += 1;
    if (characters > NOTE_VISIBLE_TEXT_MAX_LENGTH) {
      throw new AppError("Note text must not exceed 50000 characters", 400, "VALIDATION_ERROR");
    }
  }
  return { content, contentText };
}

function noteObjectId(value: string, code: "INVALID_NOTE_ID" | "INVALID_OWNER_ID"): mongoose.Types.ObjectId {
  if (!mongoose.isObjectIdOrHexString(value)) {
    throw new AppError(
      code === "INVALID_NOTE_ID" ? "Note not found" : "Authentication required",
      code === "INVALID_NOTE_ID" ? 404 : 401,
      code
    );
  }
  return new mongoose.Types.ObjectId(value);
}

export async function createNote(ownerId: string, input: CreateNoteInput): Promise<NoteDocument> {
  const user = noteObjectId(ownerId, "INVALID_OWNER_ID");
  return Note.create({
    title: input.title,
    ...prepareContent(input.content),
    user
  });
}

export async function listNotes(ownerId: string): Promise<NoteDocument[]> {
  const user = noteObjectId(ownerId, "INVALID_OWNER_ID");
  return Note.find({ user }).sort({ updatedAt: -1 });
}

export async function getNote(ownerId: string, noteId: string): Promise<NoteDocument> {
  const user = noteObjectId(ownerId, "INVALID_OWNER_ID");
  const id = noteObjectId(noteId, "INVALID_NOTE_ID");
  const note = await Note.findOne({ _id: id, user });
  if (!note) {
    throw new AppError("Note not found", 404, "NOTE_NOT_FOUND");
  }
  return note;
}

export async function updateNote(ownerId: string, noteId: string, input: UpdateNoteInput): Promise<NoteDocument> {
  const user = noteObjectId(ownerId, "INVALID_OWNER_ID");
  const id = noteObjectId(noteId, "INVALID_NOTE_ID");
  const update: Partial<Pick<INote, "title" | "content" | "contentText">> = {};
  if (input.title !== undefined) {
    update.title = input.title;
  }
  if (input.content !== undefined) {
    Object.assign(update, prepareContent(input.content));
  }

  const note = await Note.findOneAndUpdate(
    { _id: id, user },
    { $set: update },
    { returnDocument: "after", runValidators: true }
  );
  if (!note) {
    throw new AppError("Note not found", 404, "NOTE_NOT_FOUND");
  }
  return note;
}

export async function deleteNote(ownerId: string, noteId: string): Promise<void> {
  const user = noteObjectId(ownerId, "INVALID_OWNER_ID");
  const id = noteObjectId(noteId, "INVALID_NOTE_ID");
  const note = await Note.findOneAndDelete({ _id: id, user });
  if (!note) {
    throw new AppError("Note not found", 404, "NOTE_NOT_FOUND");
  }
}
