import type { QueryFilter, HydratedDocument } from "mongoose";
import { Note, NOTE_VISIBLE_TEXT_MAX_LENGTH, type INote } from "../models/Note.ts";
import { extractNoteText, sanitizeNoteContent } from "../utils/noteSanitizer.ts";
import { AppError } from "../utils/AppError.ts";
import { logger } from "../utils/logger.ts";
import { noteObjectId, ownerObjectId } from "../utils/objectIds.ts";
import { ownedCategoryId } from "./categoryService.ts";
import type { CreateNoteInput, ListNotesInput, UpdateNoteInput } from "../validation/noteSchemas.ts";

export type NoteDocument = HydratedDocument<INote>;
const characterSegmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const DAY_MS = 24 * 60 * 60 * 1000;
const TRASH_RETENTION_DAYS = 30;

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

export async function createNote(ownerId: string, input: CreateNoteInput): Promise<NoteDocument> {
  const user = ownerObjectId(ownerId);
  const category = input.category === undefined ? undefined : await ownedCategoryId(user, input.category);
  const note = await Note.create({
    title: input.title,
    ...prepareContent(input.content),
    ...(category !== undefined ? { category } : {}),
    ...(input.tags !== undefined ? { tags: input.tags } : {}),
    ...(input.pinned !== undefined ? { pinned: input.pinned } : {}),
    user
  });
  if (input.pinned !== undefined) {
    logger.info({ pinned: input.pinned }, "Note pin updated");
  }
  return note;
}

export async function listNotes(
  ownerId: string,
  input: ListNotesInput
): Promise<{ notes: NoteDocument[]; meta: { page: number; limit: number; total: number } }> {
  const user = ownerObjectId(ownerId);
  const filter: QueryFilter<INote> = { user, deletedAt: null };
  if (input.category !== undefined) {
    filter.category = input.category === "none" ? null : await ownedCategoryId(user, input.category);
  }
  if (input.tag !== undefined) {
    filter.tags = input.tag;
  }
  if (input.pinned !== undefined) {
    filter.pinned = input.pinned ? true : { $ne: true };
  }
  if (input.q) {
    const search = new RegExp(input.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ title: search }, { contentText: search }, { tags: search }];
  }
  const sorts = {
    updated_desc: { updatedAt: -1, _id: -1 },
    updated_asc: { updatedAt: 1, _id: 1 },
    created_desc: { createdAt: -1, _id: -1 },
    title_asc: { title: 1, _id: 1 }
  } as const;
  const query = Note.find(filter).sort(sorts[input.sort]).skip((input.page - 1) * input.limit).limit(input.limit);
  const count = Note.countDocuments(filter);
  if (input.sort === "title_asc") {
    const collation = { locale: "en", strength: 2 };
    query.collation(collation);
    count.collation(collation);
  }
  const [notes, total] = await Promise.all([query, count]);
  return { notes, meta: { page: input.page, limit: input.limit, total } };
}

export async function getNote(ownerId: string, noteId: string): Promise<NoteDocument> {
  const user = ownerObjectId(ownerId);
  const id = noteObjectId(noteId);
  const note = await Note.findOne({ _id: id, user, deletedAt: null });
  if (!note) {
    throw new AppError("Note not found", 404, "NOTE_NOT_FOUND");
  }
  return note;
}

export async function updateNote(ownerId: string, noteId: string, input: UpdateNoteInput): Promise<NoteDocument> {
  const user = ownerObjectId(ownerId);
  const id = noteObjectId(noteId);
  const update: Partial<Pick<INote, "title" | "content" | "contentText" | "category" | "tags" | "pinned">> = {};
  if (input.title !== undefined) {
    update.title = input.title;
  }
  if (input.content !== undefined) {
    Object.assign(update, prepareContent(input.content));
  }
  if (input.category !== undefined) {
    update.category = await ownedCategoryId(user, input.category);
  }
  if (input.tags !== undefined) {
    update.tags = input.tags;
  }
  if (input.pinned !== undefined) {
    update.pinned = input.pinned;
  }

  const note = await Note.findOneAndUpdate(
    { _id: id, user, deletedAt: null },
    { $set: update },
    { returnDocument: "after", runValidators: true }
  );
  if (!note) {
    throw new AppError("Note not found", 404, "NOTE_NOT_FOUND");
  }
  if (input.pinned !== undefined) {
    logger.info({ pinned: input.pinned }, "Note pin updated");
  }
  return note;
}

export async function pinNote(ownerId: string, noteId: string, pinned: boolean): Promise<NoteDocument> {
  const note = await Note.findOneAndUpdate(
    { _id: noteObjectId(noteId), user: ownerObjectId(ownerId), deletedAt: null },
    { $set: { pinned } },
    { returnDocument: "after", runValidators: true }
  );
  if (!note) {
    throw new AppError("Note not found", 404, "NOTE_NOT_FOUND");
  }
  logger.info({ pinned }, "Note pin updated");
  return note;
}

export async function deleteNote(ownerId: string, noteId: string): Promise<void> {
  const deletedAt = new Date();
  const purgeAt = new Date(deletedAt.getTime() + TRASH_RETENTION_DAYS * DAY_MS);
  const note = await Note.findOneAndUpdate(
    { _id: noteObjectId(noteId), user: ownerObjectId(ownerId), deletedAt: null },
    { $set: { deletedAt, purgeAt } }
  );
  if (!note) {
    throw new AppError("Note not found", 404, "NOTE_NOT_FOUND");
  }
  logger.info("Note moved to Trash");
}

export async function listTrash(ownerId: string): Promise<Array<INote & { _id: NoteDocument["_id"]; daysRemaining: number }>> {
  const notes = await Note.find({ user: ownerObjectId(ownerId), deletedAt: { $ne: null } })
    .sort({ deletedAt: -1, _id: -1 });
  const now = Date.now();
  return notes.map((note) => {
    if (!note.purgeAt || !Number.isFinite(note.purgeAt.getTime())) {
      throw new Error("A trashed note has an invalid purge date");
    }
    return { ...note.toObject(), daysRemaining: Math.max(0, Math.ceil((note.purgeAt.getTime() - now) / DAY_MS)) };
  });
}

export async function restoreNote(ownerId: string, noteId: string): Promise<NoteDocument> {
  const note = await Note.findOneAndUpdate(
    { _id: noteObjectId(noteId), user: ownerObjectId(ownerId), deletedAt: { $ne: null } },
    { $set: { deletedAt: null, purgeAt: null } },
    { returnDocument: "after" }
  );
  if (!note) {
    throw new AppError("Note not found", 404, "NOTE_NOT_FOUND");
  }
  logger.info("Note restored from Trash");
  return note;
}

export async function permanentlyDeleteNote(ownerId: string, noteId: string): Promise<void> {
  const note = await Note.findOneAndDelete({
    _id: noteObjectId(noteId), user: ownerObjectId(ownerId), deletedAt: { $ne: null }
  });
  if (!note) {
    throw new AppError("Note not found", 404, "NOTE_NOT_FOUND");
  }
  logger.info("Note permanently deleted");
}

export async function restoreAllNotes(ownerId: string): Promise<number> {
  const result = await Note.updateMany(
    { user: ownerObjectId(ownerId), deletedAt: { $ne: null } },
    { $set: { deletedAt: null, purgeAt: null } }
  );
  logger.info({ count: result.modifiedCount }, "Notes restored from Trash");
  return result.modifiedCount;
}

export async function emptyTrash(ownerId: string): Promise<number> {
  const result = await Note.deleteMany({ user: ownerObjectId(ownerId), deletedAt: { $ne: null } });
  logger.info({ count: result.deletedCount }, "Trash emptied");
  return result.deletedCount;
}

export async function listTags(ownerId: string): Promise<{ tag: string; count: number }[]> {
  return Note.aggregate<{ tag: string; count: number }>([
    { $match: { user: ownerObjectId(ownerId), deletedAt: null } },
    { $unwind: "$tags" },
    { $group: { _id: { note: "$_id", tag: "$tags" } } },
    { $group: { _id: "$_id.tag", count: { $sum: 1 } } },
    { $project: { _id: 0, tag: "$_id", count: 1 } },
    { $sort: { tag: 1 } }
  ]);
}
