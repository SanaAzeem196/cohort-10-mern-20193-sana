import { RotateCcw, Trash2 } from "lucide-react";
import type { ReactElement } from "react";
import type { TrashNote } from "../services/noteService";
import { LeafSprig } from "./LeafSprig";
import { NotePreview } from "./NotePreview";

interface TrashNoteCardProps {
  note: TrashNote;
  busy: boolean;
  onRestore: () => void;
  onDelete: () => void;
}

export function TrashNoteCard({ note, busy, onRestore, onDelete }: TrashNoteCardProps): ReactElement {
  const days = Math.max(0, Math.floor((Date.now() - Date.parse(note.deletedAt)) / 86_400_000));
  const deleted = days === 0 ? "Deleted today" : `Deleted ${days} ${days === 1 ? "day" : "days"} ago`;
  return (
    <article className="note-card trash-note">
      <LeafSprig className="note-card__leaf note-card__leaf--top" mirrored />
      <LeafSprig className="note-card__leaf note-card__leaf--bottom" rotated={180} />
      <h2>{note.title}</h2>
      <NotePreview content={note.content} />
      <div className="trash-note__meta">
        <time dateTime={note.deletedAt}>{deleted}</time>
        {note.daysRemaining <= 7 && <span>{note.daysRemaining} {note.daysRemaining === 1 ? "day" : "days"} left</span>}
      </div>
      <div className="trash-note__actions">
        <button type="button" disabled={busy} aria-label={`Restore ${note.title}`} onClick={onRestore}>
          <RotateCcw size={15} aria-hidden="true" /> Restore
        </button>
        <button type="button" className="trash-note__delete" disabled={busy}
          aria-label={`Delete ${note.title} permanently`} onClick={onDelete}>
          <Trash2 size={15} aria-hidden="true" /> Delete Permanently
        </button>
      </div>
    </article>
  );
}
