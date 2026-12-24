import DOMPurify from "dompurify";
import type { ReactElement } from "react";

interface NotePreviewProps {
  content: string;
}

export function NotePreview({ content }: NotePreviewProps): ReactElement {
  const preview = DOMPurify.sanitize(content, {
    ALLOWED_TAGS: ["p", "br", "ul", "ol", "li", "strong", "em", "b", "i", "u"],
    ALLOWED_ATTR: []
  });
  return <div className="note-card__preview" dangerouslySetInnerHTML={{ __html: preview }} />;
}
