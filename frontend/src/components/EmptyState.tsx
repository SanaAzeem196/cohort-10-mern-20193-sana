import type { ReactElement } from "react";
import { NotebookPen } from "lucide-react";

interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactElement;
}

export function EmptyState({ title, description, action }: EmptyStateProps): ReactElement {
  return (
    <div className="empty-state">
      <span className="empty-state__icon"><NotebookPen size={30} /></span>
      <h2>{title}</h2>
      <p>{description}</p>
      {action}
    </div>
  );
}
