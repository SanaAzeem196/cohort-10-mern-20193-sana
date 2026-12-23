import mongoose, { type HydratedDocument } from "mongoose";
import { Note, type INote } from "../models/Note.ts";
import { sanitizeNoteContent } from "../utils/noteSanitizer.ts";
import { AppError } from "../utils/AppError.ts";
import type { CreateNoteInput, UpdateNoteInput } from "../validation/noteSchemas.ts";

export type NoteDocument = HydratedDocument<INote>;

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
    content: sanitizeNoteContent(input.content),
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
  const update: Partial<Pick<INote, "title" | "content">> = {};
  if (input.title !== undefined) {
    update.title = input.title;
  }
  if (input.content !== undefined) {
    update.content = sanitizeNoteContent(input.content);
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
