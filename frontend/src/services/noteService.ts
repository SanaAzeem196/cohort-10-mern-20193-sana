import axios from "axios";
import { z } from "zod";
import { noteSchema } from "../types/note";
import type { Note } from "../types/note";

const api = axios.create({ baseURL: "/api", withCredentials: true, timeout: 10000 });
const notesResponseSchema = z.object({
  success: z.literal(true),
  data: z.array(noteSchema)
});
const noteResponseSchema = z.object({
  success: z.literal(true),
  data: noteSchema
});
const messageResponseSchema = z.object({
  success: z.literal(true),
  data: z.object({ message: z.string() })
});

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

export async function listNotes(): Promise<Note[]> {
  try {
    const response = await api.get<unknown>("/notes");
    const result = notesResponseSchema.safeParse(response.data);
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

export async function createNote(input: { title: string; content: string }): Promise<Note> {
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

export async function updateNote(noteId: string, input: { title?: string; content?: string }): Promise<Note> {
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
