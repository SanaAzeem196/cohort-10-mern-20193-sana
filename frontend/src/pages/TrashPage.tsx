import { Lightbulb, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { ReactElement } from "react";
import { Card } from "../components/Card";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { EmptyState } from "../components/EmptyState";
import { Skeleton } from "../components/Skeleton";
import { Toast } from "../components/Toast";
import { TrashNoteCard } from "../components/TrashNoteCard";
import { useWorkspace } from "../context/WorkspaceContext";
import { emptyTrash, listTrash, NoteServiceError, permanentlyDeleteNote, restoreAllNotes, restoreNote } from "../services/noteService";
import type { TrashNote } from "../services/noteService";

type Confirmation = { kind: "delete"; note: TrashNote } | { kind: "empty" | "restore-all" };

export function TrashPage(): ReactElement {
  const { view, refreshTags, trashRevision, refreshTrash } = useWorkspace();
  const [notes, setNotes] = useState<TrashNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  useEffect((): (() => void) => {
    let active = true;
    setLoading(true);
    setLoadError("");
    listTrash().then(
      (data): void => { if (active) { setNotes(data); setLoading(false); } },
      (error: unknown): void => {
        if (active) {
          setLoadError(error instanceof NoteServiceError ? error.message : "Could not load Trash.");
          setLoading(false);
        }
      }
    );
    return (): void => { active = false; };
  }, [revision, trashRevision]);

  async function performAction(action: Confirmation | { kind: "restore"; note: TrashNote }): Promise<void> {
    if (busy) { return; }
    setBusy(true);
    setActionError("");
    setDialogError("");
    setNotice("");
    try {
      if (action.kind === "restore") {
        await restoreNote(action.note._id);
        refreshTags();
        setNotice("Note restored");
      } else if (action.kind === "delete") {
        await permanentlyDeleteNote(action.note._id);
        setNotice("Note permanently deleted");
      } else if (action.kind === "restore-all") {
        const count = await restoreAllNotes();
        refreshTags();
        setNotice(count === 0 ? "No notes to restore" : `${count} ${count === 1 ? "note" : "notes"} restored`);
      } else {
        const count = await emptyTrash();
        setNotice(count === 0 ? "Trash was already empty" : "Trash emptied");
      }
      setConfirmation(null);
      refreshTrash();
    } catch (error: unknown) {
      const message = error instanceof NoteServiceError ? error.message : "Could not update Trash. Please try again.";
      if (action.kind === "restore") { setActionError(message); } else { setDialogError(message); }
    } finally {
      setBusy(false);
    }
  }

  const title = confirmation?.kind === "delete" ? "Delete Note?"
    : confirmation?.kind === "empty" ? "Empty Trash?" : "Restore All Notes?";
  const message = confirmation?.kind === "delete" ? "Are you sure you want to delete this note? This action cannot be undone."
    : confirmation?.kind === "empty" ? "Permanently delete all notes in Trash? This action cannot be undone."
      : "Restore all notes in Trash to My Notes?";
  const confirmLabel = confirmation?.kind === "delete" ? "Delete"
    : confirmation?.kind === "empty" ? "Empty Trash" : "Restore All";

  return (
    <section className="trash-page">
      {notice && <Toast message={notice} onClose={(): void => setNotice("")} />}
      <Card className="notes-panel trash-panel">
        <div className="trash-page__header">
          <div>
            <h1><Trash2 size={22} aria-hidden="true" /> Trash</h1>
            <p>Items here will be permanently deleted after 30 days.</p>
          </div>
          <div className="trash-page__header-actions">
            <button type="button" className="button button--danger" disabled={busy || loading || Boolean(loadError) || notes.length === 0}
              onClick={(): void => { setDialogError(""); setConfirmation({ kind: "empty" }); }}>
              <Trash2 size={16} aria-hidden="true" /> Empty Trash
            </button>
            <button type="button" className="button button--secondary" disabled={busy || loading || Boolean(loadError) || notes.length === 0}
              onClick={(): void => { setDialogError(""); setConfirmation({ kind: "restore-all" }); }}>Restore All</button>
          </div>
        </div>
        <div className="trash-page__banner"><Lightbulb size={19} aria-hidden="true" />
          <span>Notes in Trash are kept for 30 days before being permanently deleted.</span>
        </div>
        {actionError && <p className="error" role="alert">{actionError}</p>}
        {loading ? (
          <div className="notes-grid" role="status" aria-label="Loading Trash">
            {[1, 2, 3].map((item) => <Skeleton variant="card" key={item} />)}
          </div>
        ) : loadError ? (
          <div className="notes-error"><p className="error" role="alert">{loadError}</p>
            <button type="button" onClick={(): void => setRevision((value) => value + 1)}>Retry</button></div>
        ) : notes.length === 0 ? (
          <EmptyState title="Trash is empty" description="Deleted notes will appear here." />
        ) : (
          <div className={`notes-grid notes-grid--${view}`}>
            {notes.map((note) => <TrashNoteCard key={note._id} note={note} busy={busy}
              onRestore={(): void => { void performAction({ kind: "restore", note }); }}
              onDelete={(): void => { setDialogError(""); setConfirmation({ kind: "delete", note }); }} />)}
          </div>
        )}
      </Card>
      <ConfirmDialog open={confirmation !== null} title={title} message={message} confirmLabel={confirmLabel}
        destructive={confirmation?.kind !== "restore-all"} busy={busy} error={dialogError}
        onClose={(): void => setConfirmation(null)}
        onConfirm={(): void => { if (confirmation) { void performAction(confirmation); } }} />
    </section>
  );
}
