import { useEffect, useState } from "react";
import type { ReactElement } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { AuthServiceError } from "../services/authService";
import { deleteNote, listNotes, NoteServiceError } from "../services/noteService";
import type { Note } from "../types/note";

export function DashboardPage(): ReactElement {
  const { state, logout } = useAuth();
  const [error, setError] = useState<string>("");
  const [pending, setPending] = useState<boolean>(false);
  const [notes, setNotes] = useState<Note[]>([]);
  const [loadingNotes, setLoadingNotes] = useState<boolean>(true);
  const [deletingId, setDeletingId] = useState<string>("");
  const navigate = useNavigate();

  useEffect((): (() => void) => {
    let active = true;
    listNotes().then(
      (loadedNotes: Note[]): void => {
        if (active) {
          setNotes(loadedNotes);
          setLoadingNotes(false);
        }
      },
      (caught: unknown): void => {
        if (active) {
          setError(caught instanceof NoteServiceError ? caught.message : "Could not load notes.");
          setLoadingNotes(false);
        }
      }
    );
    return (): void => {
      active = false;
    };
  }, []);

  async function handleLogout(): Promise<void> {
    setError("");
    setPending(true);
    try {
      await logout();
    } catch (caught: unknown) {
      setError(caught instanceof AuthServiceError ? caught.message : "Could not sign out. Please try again.");
    } finally {
      setPending(false);
    }
  }

  if (state.status !== "ready" || !state.user) {
    throw new Error("Dashboard requires an authenticated user");
  }

  async function handleDelete(note: Note): Promise<void> {
    if (!window.confirm(`Delete "${note.title}"?`)) {
      return;
    }
    setError("");
    setDeletingId(note._id);
    try {
      await deleteNote(note._id);
      setNotes((currentNotes: Note[]): Note[] =>
        currentNotes.filter((currentNote: Note): boolean => currentNote._id !== note._id)
      );
    } catch (caught: unknown) {
      setError(caught instanceof NoteServiceError ? caught.message : "Could not delete the note.");
    } finally {
      setDeletingId("");
    }
  }

  return (
    <section className="card dashboard">
      <div className="dashboard-header">
        <h1>Welcome, {state.user.name}</h1>
        <button type="button" className="secondary-button" onClick={(): void => { void handleLogout(); }} disabled={pending}>
          {pending ? "Signing out..." : "Sign out"}
        </button>
      </div>
      <button type="button" onClick={(): void => { navigate("/notes/new"); }}>Create note</button>
      {error && <p className="error" role="alert">{error}</p>}
      {loadingNotes ? (
        <p role="status">Loading notes...</p>
      ) : notes.length === 0 ? (
        <p>No notes yet.</p>
      ) : (
        <ul className="note-list">
          {notes.map((note: Note): ReactElement => (
            <li key={note._id}>
              <button
                type="button"
                className="note-open"
                onClick={(): void => { navigate(`/notes/${note._id}`); }}
              >
                {note.title}
              </button>
              <button
                type="button"
                className="danger-button"
                onClick={(): void => { void handleDelete(note); }}
                disabled={deletingId === note._id}
              >
                {deletingId === note._id ? "Deleting..." : "Delete"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
