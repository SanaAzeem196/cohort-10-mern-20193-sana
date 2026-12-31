import { useEffect, useState } from "react";
import type { ReactElement } from "react";
import { ChevronDown, Plus, Search } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { useWorkspace } from "../../context/WorkspaceContext";
import { ViewToggle } from "../ViewToggle";
import { Notifications } from "../Notifications";
import { Toast } from "../Toast";
import { useSafeNavigate } from "../../hooks/useSafeNavigate";

export function TopBar(): ReactElement {
  const navigate = useNavigate();
  const { navigateSafely, navigationError, clearNavigationError } = useSafeNavigate();
  const location = useLocation();
  const { categories, categoriesLoading, categoriesError, refreshCategories, view, setView } = useWorkspace();
  const query = location.pathname === "/notes" ? new URLSearchParams(location.search).get("q") ?? "" : "";
  const [search, setSearch] = useState(query);

  useEffect((): void => { setSearch(query); }, [query, location.pathname]);
  useEffect((): (() => void) => {
    const timer = window.setTimeout((): void => {
      const trimmed = search.trim();
      if (trimmed === query) {
        return;
      }
      const params = location.pathname === "/notes" ? new URLSearchParams(location.search) : new URLSearchParams();
      if (trimmed) { params.set("q", trimmed); } else { params.delete("q"); }
      params.delete("page");
      void navigateSafely({ pathname: "/notes", search: params.toString() }, { replace: true });
    }, 350);
    return (): void => window.clearTimeout(timer);
  }, [search, query, location.pathname, location.search, navigateSafely]);

  return (
    <header className="top-bar">
      {navigationError && <Toast tone="error" message={navigationError} onClose={clearNavigationError} />}
      <label className="top-bar__search">
        <Search size={17} aria-hidden="true" />
        <input aria-label="Search notes" placeholder="search by title, content, tags" maxLength={100}
          value={search} onChange={(event): void => setSearch(event.target.value)} />
      </label>
      <Notifications />
      <ViewToggle value={view} onChange={setView} />
      <div className="top-bar__create">
        <button type="button" className="top-bar__new-note" onClick={(): void => { void navigate("/notes/new"); }}>
          <Plus size={18} /> New Note
        </button>
        <details className="new-note-menu">
          <summary aria-label="Choose note category"><ChevronDown size={16} /></summary>
          <div className="new-note-menu__options">
            <button type="button" onClick={(): void => { void navigate("/notes/new"); }}>Blank note</button>
            {categoriesLoading && <p role="status">Loading categories...</p>}
            {categoriesError && <p className="error" role="alert">{categoriesError} <button type="button" onClick={refreshCategories}>Retry</button></p>}
            {categories.map((category) => (
              <button key={category._id} type="button" onClick={(): void => {
                void navigateSafely(`/notes/new?category=${encodeURIComponent(category._id)}`);
              }}>New note in {category.name}</button>
            ))}
          </div>
        </details>
      </div>
    </header>
  );
}
