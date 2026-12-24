import DOMPurify from "dompurify";
import { Pencil, Pin, Tag, Trash2 } from "lucide-react";
import type { ReactElement } from "react";
import type { Category } from "../services/noteService";
import type { Note } from "../types/note";
import { LeafSprig } from "./LeafSprig";

interface NoteCardProps {
  note: Note;
  category: Category | undefined;
  busy: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onPin: () => void;
  onCategory: () => void;
  onTag: (tag: string) => void;
}

export function NoteCard({ note, category, busy, onEdit, onDelete, onPin, onCategory, onTag }: NoteCardProps): ReactElement {
  const preview = DOMPurify.sanitize(note.content, {
    ALLOWED_TAGS: ["p", "br", "ul", "ol", "li", "strong", "em", "b", "i", "u"],
    ALLOWED_ATTR: []
  });
  return (
    <article className="note-card">
      <LeafSprig className="note-card__leaf note-card__leaf--top" mirrored />
      <LeafSprig className="note-card__leaf note-card__leaf--bottom" rotated={180} />
      <div className="note-card__header">
        <button type="button" className="note-card__category" onClick={onCategory}>
          {note.pinned && <Pin size={12} fill="currentColor" aria-hidden="true" />}
          {category?.name ?? (note.category ? "Category unavailable" : "Uncategorized")}
        </button>
        <button type="button" className="note-card__icon" aria-label={`${note.pinned ? "Unpin" : "Pin"} ${note.title}`}
          aria-pressed={Boolean(note.pinned)} disabled={busy} onClick={onPin}>
          <Pin size={18} fill={note.pinned ? "currentColor" : "none"} />
        </button>
      </div>
      <h2><button type="button" className="note-card__title" onClick={onEdit}>{note.title}</button></h2>
      <div className="note-card__preview" dangerouslySetInnerHTML={{ __html: preview }} />
      <div className="note-card__meta">
        <div className="note-card__tags">
          {(note.tags?.length ?? 0) > 0 && <Tag size={15} aria-hidden="true" />}
          {note.tags?.map((tag) => <button type="button" key={tag} onClick={(): void => onTag(tag)}>#{tag}</button>)}
        </div>
        <time dateTime={note.updatedAt}>{new Date(note.updatedAt).toLocaleDateString("en-US", {
          month: "short", day: "numeric", year: "numeric"
        })}</time>
      </div>
      <div className="note-card__actions">
        <button type="button" className="note-card__icon" aria-label={`Edit ${note.title}`} onClick={onEdit}><Pencil size={17} /></button>
        <button type="button" className="note-card__icon" aria-label={`Delete ${note.title}`} disabled={busy} onClick={onDelete}><Trash2 size={17} /></button>
      </div>
    </article>
  );
}
