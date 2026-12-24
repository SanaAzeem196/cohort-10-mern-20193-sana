import type { ReactElement } from "react";
import { Grid2X2, List } from "lucide-react";

export type NoteViewMode = "grid" | "list";

interface ViewToggleProps {
  value: NoteViewMode;
  onChange: (value: NoteViewMode) => void;
}

export function ViewToggle({ value, onChange }: ViewToggleProps): ReactElement {
  return (
    <div className="view-toggle" role="group" aria-label="Note view">
      <button type="button" aria-label="Grid view" aria-pressed={value === "grid"} onClick={(): void => onChange("grid")}>
        <Grid2X2 size={18} />
      </button>
      <button type="button" aria-label="List view" aria-pressed={value === "list"} onClick={(): void => onChange("list")}>
        <List size={18} />
      </button>
    </div>
  );
}
