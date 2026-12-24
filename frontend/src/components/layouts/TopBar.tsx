import type { ReactElement } from "react";
import { Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";

export function TopBar(): ReactElement {
  const navigate = useNavigate();

  return (
    <header className="top-bar">
      <button type="button" className="top-bar__new-note" onClick={(): void => { navigate("/notes/new"); }}>
        <Plus size={18} />
        New Note
      </button>
    </header>
  );
}
