import { Types } from "mongoose";
import { Note } from "../models/Note.ts";
import { extractNoteText, sanitizeNoteContent } from "../utils/noteSanitizer.ts";

interface BackfillResult {
  examined: number;
  updated: number;
  skipped: number;
}

export async function backfillNotes(noteIds?: Types.ObjectId[]): Promise<BackfillResult> {
  const result: BackfillResult = { examined: 0, updated: 0, skipped: 0 };
  if (noteIds && noteIds.length === 0) {
    return result;
  }
  const cursor = Note.collection.find({
    ...(noteIds ? { _id: { $in: noteIds } } : {}),
    $or: [{ contentText: { $exists: false } }, { pinned: { $exists: false } }, { tags: { $exists: false } }]
  });
  for await (const note of cursor) {
    result.examined += 1;
    const filter: Record<string, unknown> = { _id: note._id };
    const update: Record<string, string | boolean | string[]> = {};
    if (!Object.hasOwn(note, "contentText")) {
      if (typeof note.content !== "string") {
        throw new Error("Cannot backfill a note without valid content");
      }
      filter.contentText = { $exists: false };
      filter.content = note.content;
      update.contentText = extractNoteText(sanitizeNoteContent(note.content));
    }
    if (!Object.hasOwn(note, "pinned")) {
      filter.pinned = { $exists: false };
      update.pinned = false;
    }
    if (!Object.hasOwn(note, "tags")) {
      filter.tags = { $exists: false };
      update.tags = [];
    }
    const write = await Note.collection.updateOne(filter, { $set: update });
    if (write.modifiedCount === 1) {
      result.updated += 1;
    } else {
      result.skipped += 1;
    }
  }
  return result;
}
