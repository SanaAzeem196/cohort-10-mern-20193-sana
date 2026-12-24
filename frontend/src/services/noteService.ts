import axios from "axios";
import { z } from "zod";
import { noteSchema } from "../types/note";
import type { Note } from "../types/note";

const api = axios.create({ baseURL: "/api", withCredentials: true, timeout: 10000 });
const notesResponseSchema = z.object({
  success: z.literal(true),
  data: z.array(noteSchema),
  meta: z.object({
    page: z.number().int().positive(),
    limit: z.number().int().positive().max(100),
    total: z.number().int().nonnegative()
  }).optional()
});
const noteResponseSchema = z.object({
  success: z.literal(true),
  data: noteSchema
});
const messageResponseSchema = z.object({
  success: z.literal(true),
  data: z.object({ message: z.string() })
});
const categorySchema = z.object({ _id: z.string().min(1), name: z.string(), color: z.string() });
const tagSchema = z.object({ tag: z.string(), count: z.number().int().nonnegative() });
const categoriesResponseSchema = z.object({ success: z.literal(true), data: z.array(categorySchema) });
const tagsResponseSchema = z.object({ success: z.literal(true), data: z.array(tagSchema) });
const notificationsResponseSchema = z.object({
  success: z.literal(true),
  data: z.object({
    notifications: z.array(z.object({
      id: z.string().min(1), title: z.string().min(1), daysRemaining: z.number().int().min(0).max(3)
    })),
    count: z.number().int().nonnegative()
  }).refine((data) => data.count === data.notifications.length &&
    new Set(data.notifications.map((item) => item.id)).size === data.count)
});
const trashNoteSchema = noteSchema.extend({
  deletedAt: z.string().datetime({ offset: true }),
  purgeAt: z.string().datetime({ offset: true }),
  daysRemaining: z.number().int().nonnegative()
});
const trashResponseSchema = z.object({ success: z.literal(true), data: z.array(trashNoteSchema) });
const restoreAllResponseSchema = z.object({
  success: z.literal(true), data: z.object({ restoredCount: z.number().int().nonnegative() })
});
const emptyTrashResponseSchema = z.object({
  success: z.literal(true), data: z.object({ deletedCount: z.number().int().nonnegative() })
});

export type Category = z.infer<typeof categorySchema>;
export type TagCount = z.infer<typeof tagSchema>;
export type Notifications = z.infer<typeof notificationsResponseSchema>["data"];
export type TrashNote = z.infer<typeof trashNoteSchema>;
export type NoteSort = "updated_desc" | "updated_asc" | "created_desc" | "title_asc";
export interface NotesQuery {
  q?: string;
  category?: string;
  tag?: string;
  pinned?: boolean;
  sort?: NoteSort;
  page: number;
  limit: number;
}
export interface NotesPage {
  notes: Note[];
  total: number;
}
export interface NoteInput {
  title: string;
  content: string;
  category?: string | null;
  tags?: string[];
  pinned?: boolean;
}

export class NoteServiceError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "NoteServiceError";
  }
}

function toNoteError(error: unknown): NoteServiceError {
  if (error instanceof NoteServiceError) {
    return error;
  }
  if (axios.isAxiosError(error)) {
    if (!error.response) {
      return new NoteServiceError("Cannot reach the server. Please try again.");
    }
    if (error.response.status === 401) {
      return new NoteServiceError("Your session has expired. Please sign in again.");
    }
  }
  return new NoteServiceError("Could not load notes. Please try again.");
}

function toTrashError(error: unknown, fallback: string, missingNote = false): NoteServiceError {
  if (error instanceof NoteServiceError) {
    return error;
  }
  if (axios.isAxiosError(error)) {
    if (!error.response || error.response.status === 401) {
      return toNoteError(error);
    }
    if (missingNote && error.response.status === 404) {
      return new NoteServiceError("This note is no longer in Trash. Refresh the page and try again.");
    }
  }
  return new NoteServiceError(fallback);
}

export async function listNotes(): Promise<Note[]> {
  try {
    const notes: Note[] = [];
    const ids = new Set<string>();
    let page = 1;
    for (;;) {
      const response = await api.get<unknown>("/notes", { params: { page, limit: 100 } });
      const result = notesResponseSchema.safeParse(response.data);
      if (!result.success) {
        throw new NoteServiceError("The server returned an invalid response.");
      }
      const { data, meta } = result.data;
      if (!meta) {
        if (page !== 1) {
          throw new NoteServiceError("The server returned an invalid response.");
        }
        return data;
      }
      if (meta.page !== page || meta.limit !== 100 || data.length > meta.limit) {
        throw new NoteServiceError("The server returned an invalid response.");
      }
      const expectedCount = Math.min(meta.limit, Math.max(0, meta.total - (page - 1) * meta.limit));
      if (data.length !== expectedCount) {
        throw new NoteServiceError("Notes changed while loading. Please try again.");
      }
      for (const note of data) {
        if (ids.has(note._id)) {
          throw new NoteServiceError("Notes changed while loading. Please try again.");
        }
        ids.add(note._id);
        notes.push(note);
      }
      if (page * meta.limit >= meta.total) {
        if (notes.length !== meta.total) {
          throw new NoteServiceError("Notes changed while loading. Please try again.");
        }
        return notes;
      }
      page += 1;
    }
  } catch (error: unknown) {
    throw toNoteError(error);
  }
}

export async function listNotesPage(query: NotesQuery): Promise<NotesPage> {
  try {
    const response = await api.get<unknown>("/notes", { params: query });
    const result = notesResponseSchema.safeParse(response.data);
    if (!result.success || !result.data.meta ||
        result.data.meta.page !== query.page || result.data.meta.limit !== query.limit ||
        result.data.data.length > query.limit) {
      throw new NoteServiceError("The server returned an invalid response.");
    }
    return { notes: result.data.data, total: result.data.meta.total };
  } catch (error: unknown) {
    throw toNoteError(error);
  }
}

export async function listCategories(): Promise<Category[]> {
  try {
    const response = await api.get<unknown>("/categories");
    const result = categoriesResponseSchema.safeParse(response.data);
    if (!result.success) {
      throw new NoteServiceError("The server returned an invalid response.");
    }
    return result.data.data;
  } catch (error: unknown) {
    throw toNoteError(error);
  }
}

export async function createCategory(name: string): Promise<Category> {
  try {
    const response = await api.post<unknown>("/categories", { name });
    const result = z.object({ success: z.literal(true), data: categorySchema }).safeParse(response.data);
    if (!result.success) {
      throw new NoteServiceError("The server returned an invalid response.");
    }
    return result.data.data;
  } catch (error: unknown) {
    if (axios.isAxiosError(error) && error.response?.status === 409) {
      throw new NoteServiceError("A category with this name already exists.");
    }
    throw toNoteError(error);
  }
}

export async function listTags(): Promise<TagCount[]> {
  try {
    const response = await api.get<unknown>("/tags");
    const result = tagsResponseSchema.safeParse(response.data);
    if (!result.success) {
      throw new NoteServiceError("The server returned an invalid response.");
    }
    return result.data.data;
  } catch (error: unknown) {
    throw toNoteError(error);
  }
}

export async function listNotifications(): Promise<Notifications> {
  try {
    const response = await api.get<unknown>("/notifications");
    const result = notificationsResponseSchema.safeParse(response.data);
    if (!result.success) {
      throw new NoteServiceError("The server returned an invalid response.");
    }
    return result.data.data;
  } catch (error: unknown) {
    throw toTrashError(error, "Could not load notifications. Please try again.");
  }
}

export async function setNotePinned(noteId: string, pinned: boolean): Promise<Note> {
  try {
    const response = await api.patch<unknown>(`/notes/${encodeURIComponent(noteId)}/pin`, { pinned });
    const result = noteResponseSchema.safeParse(response.data);
    if (!result.success) {
      throw new NoteServiceError("The server returned an invalid response.");
    }
    return result.data.data;
  } catch (error: unknown) {
    throw toNoteError(error);
  }
}

export async function getNote(noteId: string): Promise<Note> {
  try {
    const response = await api.get<unknown>(`/notes/${encodeURIComponent(noteId)}`);
    const result = noteResponseSchema.safeParse(response.data);
    if (!result.success) {
      throw new NoteServiceError("The server returned an invalid response.");
    }
    return result.data.data;
  } catch (error: unknown) {
    throw toNoteError(error);
  }
}

export async function createNote(input: NoteInput): Promise<Note> {
  try {
    const response = await api.post<unknown>("/notes", input);
    const result = noteResponseSchema.safeParse(response.data);
    if (!result.success) {
      throw new NoteServiceError("The server returned an invalid response.");
    }
    return result.data.data;
  } catch (error: unknown) {
    throw toNoteError(error);
  }
}

export async function updateNote(noteId: string, input: Partial<NoteInput>): Promise<Note> {
  try {
    const response = await api.put<unknown>(`/notes/${encodeURIComponent(noteId)}`, input);
    const result = noteResponseSchema.safeParse(response.data);
    if (!result.success) {
      throw new NoteServiceError("The server returned an invalid response.");
    }
    return result.data.data;
  } catch (error: unknown) {
    throw toNoteError(error);
  }
}

export async function deleteNote(noteId: string): Promise<void> {
  try {
    const response = await api.delete<unknown>(`/notes/${encodeURIComponent(noteId)}`);
    if (!messageResponseSchema.safeParse(response.data).success) {
      throw new NoteServiceError("The server returned an invalid response.");
    }
  } catch (error: unknown) {
    throw toNoteError(error);
  }
}

export async function listTrash(): Promise<TrashNote[]> {
  try {
    const response = await api.get<unknown>("/notes/trash");
    const result = trashResponseSchema.safeParse(response.data);
    if (!result.success) {
      throw new NoteServiceError("The server returned an invalid response.");
    }
    return result.data.data;
  } catch (error: unknown) {
    throw toTrashError(error, "Could not load Trash. Please try again.");
  }
}

export async function restoreNote(noteId: string): Promise<Note> {
  try {
    const response = await api.post<unknown>(`/notes/${encodeURIComponent(noteId)}/restore`);
    const result = noteResponseSchema.safeParse(response.data);
    if (!result.success) {
      throw new NoteServiceError("The server returned an invalid response.");
    }
    return result.data.data;
  } catch (error: unknown) {
    throw toTrashError(error, "Could not restore the note. Please try again.", true);
  }
}

export async function permanentlyDeleteNote(noteId: string): Promise<void> {
  try {
    const response = await api.delete<unknown>(`/notes/${encodeURIComponent(noteId)}/permanent`);
    if (!messageResponseSchema.safeParse(response.data).success) {
      throw new NoteServiceError("The server returned an invalid response.");
    }
  } catch (error: unknown) {
    throw toTrashError(error, "Could not delete the note. Please try again.", true);
  }
}

export async function restoreAllNotes(): Promise<number> {
  try {
    const response = await api.post<unknown>("/notes/trash/restore-all");
    const result = restoreAllResponseSchema.safeParse(response.data);
    if (!result.success) {
      throw new NoteServiceError("The server returned an invalid response.");
    }
    return result.data.data.restoredCount;
  } catch (error: unknown) {
    throw toTrashError(error, "Could not restore notes. Please try again.");
  }
}

export async function emptyTrash(): Promise<number> {
  try {
    const response = await api.delete<unknown>("/notes/trash");
    const result = emptyTrashResponseSchema.safeParse(response.data);
    if (!result.success) {
      throw new NoteServiceError("The server returned an invalid response.");
    }
    return result.data.data.deletedCount;
  } catch (error: unknown) {
    throw toTrashError(error, "Could not empty Trash. Please try again.");
  }
}
