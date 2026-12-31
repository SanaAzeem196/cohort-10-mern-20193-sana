import { useEffect, useState } from "react";
import type { ReactElement } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Card } from "../components/Card";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { EmptyState } from "../components/EmptyState";
import { NoteCard } from "../components/NoteCard";
import { NoteStats } from "../components/NoteStats";
import { Skeleton } from "../components/Skeleton";
import { Toast } from "../components/Toast";
import { useAuth } from "../context/AuthContext";
import { useWorkspace } from "../context/WorkspaceContext";
import { deleteNote, listNotesPage, NoteServiceError, setNotePinned } from "../services/noteService";
import type { NoteSort, NotesQuery } from "../services/noteService";
import type { Note } from "../types/note";
import { useSafeNavigate } from "../hooks/useSafeNavigate";

interface NotesPageProps {
  dashboard?: boolean;
}

export function NotesPage({ dashboard = false }: NotesPageProps): ReactElement {
  const { state } = useAuth();
  const { categories, categoriesError, refreshCategories, view, refreshTags, refreshTrash, notesRevision } = useWorkspace();
  const navigate = useNavigate();
  const { navigateSafely, navigationError, clearNavigationError } = useSafeNavigate();
  const location = useLocation();
  const [notice, setNotice] = useState<string>(() => {
    const state: unknown = location.state;
    if (state && typeof state === "object" && "notice" in state &&
        (state.notice === "Note created" || state.notice === "Note saved")) {
      return state.notice;
    }
    return "";
  });
  const [params, setParams] = useSearchParams();
  const q = dashboard ? "" : params.get("q") ?? "";
  const category = dashboard ? "" : params.get("category") ?? "";
  const tag = dashboard ? "" : params.get("tag") ?? "";
  const pinned = !dashboard && params.get("pinned") === "true";
  const sortValue = dashboard ? "updated_desc" : params.get("sort") ?? "updated_desc";
  const sort: NoteSort = sortValue === "updated_asc" || sortValue === "created_desc" || sortValue === "title_asc"
    ? sortValue : "updated_desc";
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [notes, setNotes] = useState<Note[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Note | null>(null);
  const [deleteError, setDeleteError] = useState("");

  useEffect((): void => {
    if (notice && location.state) {
      void navigate({ pathname: location.pathname, search: location.search }, { replace: true, state: null });
    }
  }, [notice, location.pathname, location.search, location.state, navigate]);

  useEffect((): void => { setPage(1); }, [q, category, tag, pinned, sort, dashboard]);
  useEffect((): (() => void) => {
    let active = true;
    setLoading(true);
    setLoadError("");
    const query: NotesQuery = {
      page, limit: dashboard ? 6 : 20, sort,
      ...(q ? { q } : {}), ...(category ? { category } : {}),
      ...(tag ? { tag } : {}), ...(pinned ? { pinned: true } : {})
    };
    listNotesPage(query).then(
      (result): void => {
        if (active) {
          if (page > 1 && result.notes.length === 0 && result.total <= (page - 1) * query.limit) {
            setPage((current) => current - 1);
            return;
          }
          setNotes(result.notes);
          setTotal(result.total);
          setLoading(false);
        }
      },
      (error: unknown): void => {
        if (active) {
          setLoadError(error instanceof NoteServiceError ? error.message : "Could not load notes.");
          setLoading(false);
        }
      }
    );
    return (): void => { active = false; };
  }, [q, category, tag, pinned, sort, page, dashboard, revision, notesRevision]);

  function filter(key: string, value: string): void {
    const next = new URLSearchParams(dashboard ? "" : params);
    if (value) { next.set(key, value); } else { next.delete(key); }
    void navigateSafely({ pathname: "/notes", search: next.toString() });
  }

  async function performAction(note: Note, action: "delete" | "pin"): Promise<void> {
    setActionError("");
    setDeleteError("");
    setBusy(note._id);
    try {
      if (action === "delete") {
        await deleteNote(note._id);
        setDeleteTarget(null);
        setNotice("Note moved to Trash");
        refreshTags();
        refreshTrash();
      } else {
        await setNotePinned(note._id, !note.pinned);
      }
      setRevision((value) => value + 1);
    } catch (error: unknown) {
      const message = error instanceof NoteServiceError ? error.message : "Could not update the note.";
      if (action === "delete") { setDeleteError(message); } else { setActionError(message); }
    } finally {
      setBusy("");
    }
  }

  if (state.status !== "ready" || !state.user) {
    throw new Error("Notes require an authenticated user");
  }
  const hasFilters = Boolean(q || category || tag || pinned);
  const activeCategory = categories.find((item) => item._id === category);

  return (
    <section className="notes-page">
      {navigationError && <Toast tone="error" message={navigationError} onClose={clearNavigationError} />}
      {notice && <Toast message={notice} onClose={(): void => setNotice("")} />}
      {dashboard && <h1>Welcome, {state.user.name.trim().split(/\s+/)[0]}</h1>}
      {dashboard && <NoteStats compact revision={revision + notesRevision} />}
      {dashboard && <h2 className="notes-page__subtitle">Recently edited</h2>}
      {!dashboard && <h1 className="visually-hidden">{pinned ? "Pinned Notes" : "My Notes"}</h1>}
      <Card className="notes-panel">
        {categoriesError && <p className="error" role="alert">
          Could not load categories. <button type="button" onClick={refreshCategories}>Retry categories</button>
        </p>}
        {!dashboard && (
          <div className="notes-panel__toolbar">
            <div className="filter-chips">
              {hasFilters && <span>Filtered by:</span>}
              {q && <button type="button" onClick={(): void => filter("q", "")}>Search: {q} ×</button>}
              {category && <button type="button" onClick={(): void => filter("category", "")}>
                {category === "none" ? "Uncategorized" : activeCategory?.name ?? "Category"} ×
              </button>}
              {tag && <button type="button" onClick={(): void => filter("tag", "")}>#{tag} ×</button>}
              {pinned && <button type="button" onClick={(): void => filter("pinned", "")}>Pinned ×</button>}
            </div>
            <label className="notes-sort">Sort
              <select aria-label="Sort notes" value={sort} onChange={(event): void => filter("sort", event.target.value)}>
                <option value="updated_desc">Newest updated</option>
                <option value="updated_asc">Oldest updated</option>
                <option value="created_desc">Recently created</option>
                <option value="title_asc">Title A to Z</option>
              </select>
            </label>
          </div>
        )}
        {actionError && <p className="error" role="alert">{actionError}</p>}
        {loading ? (
          <div className="notes-grid" role="status" aria-label="Loading notes">
            {[1, 2, 3].map((item) => <Skeleton variant="card" key={item} />)}
          </div>
        ) : loadError ? (
          <div className="notes-error"><p role="alert" className="error">{loadError}</p>
            <button type="button" onClick={(): void => setRevision((value) => value + 1)}>Retry</button></div>
        ) : notes.length === 0 ? (
          <EmptyState
            title={pinned && !q && !category && !tag ? "No pinned notes yet" : hasFilters ? "No notes match your search" : "No notes yet"}
            description={hasFilters ? "Try another filter or search." : "write your first note to keep your thoughts safe forever"}
            action={hasFilters
              ? <button type="button" className="button button--secondary" onClick={(): void => setParams({})}>Clear filters</button>
              : <button type="button" className="button button--primary" onClick={(): void => { void navigate("/notes/new"); }}>+ Create Note</button>}
          />
        ) : (
          <>
            <div className={`notes-grid notes-grid--${dashboard ? "grid" : view}`}>
              {notes.map((note) => (
                <NoteCard key={note._id} note={note} category={categories.find((item) => item._id === note.category)}
                  busy={Boolean(busy)} onEdit={(): void => { void navigate(`/notes/edit/${encodeURIComponent(note._id)}`); }}
                  onDelete={(): void => { setDeleteError(""); setDeleteTarget(note); }}
                  onPin={(): void => { void performAction(note, "pin"); }}
                  onCategory={(): void => filter("category", note.category ?? "none")}
                  onTag={(value): void => filter("tag", value)} />
              ))}
            </div>
            {!dashboard && total > 20 && <div className="notes-pagination">
              <button type="button" disabled={page === 1} onClick={(): void => setPage((value) => value - 1)}>Previous</button>
              <span>Page {page} of {Math.ceil(total / 20)}</span>
              <button type="button" disabled={page * 20 >= total} onClick={(): void => setPage((value) => value + 1)}>Next</button>
            </div>}
          </>
        )}
      </Card>
      <ConfirmDialog open={deleteTarget !== null} title="Delete Note?"
        message="This note will be moved to Trash. You can restore it within 30 days."
        confirmLabel="Delete" busy={Boolean(busy)} error={deleteError}
        onClose={(): void => setDeleteTarget(null)}
        onConfirm={(): void => { if (deleteTarget) { void performAction(deleteTarget, "delete"); } }} />
    </section>
  );
}
