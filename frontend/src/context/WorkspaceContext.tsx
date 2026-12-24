import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ReactElement, ReactNode } from "react";
import type { NoteViewMode } from "../components/ViewToggle";
import { listCategories, listTags, NoteServiceError } from "../services/noteService";
import type { Category, TagCount } from "../services/noteService";

interface WorkspaceContextValue {
  categories: Category[];
  tags: TagCount[];
  categoriesLoading: boolean;
  tagsLoading: boolean;
  categoriesError: string;
  tagsError: string;
  refreshCategories: () => void;
  refreshTags: () => void;
  trashRevision: number;
  refreshTrash: () => void;
  notesRevision: number;
  refreshNotes: () => void;
  view: NoteViewMode;
  setView: (view: NoteViewMode) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }): ReactElement {
  const [categories, setCategories] = useState<Category[]>([]);
  const [tags, setTags] = useState<TagCount[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [tagsLoading, setTagsLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState("");
  const [tagsError, setTagsError] = useState("");
  const [categoryRevision, setCategoryRevision] = useState(0);
  const [tagRevision, setTagRevision] = useState(0);
  const [trashRevision, setTrashRevision] = useState(0);
  const [notesRevision, setNotesRevision] = useState(0);
  const [storageError, setStorageError] = useState("");
  const [view, setViewState] = useState<NoteViewMode>("grid");

  const refreshCategories = useCallback((): void => setCategoryRevision((value) => value + 1), []);
  const refreshTags = useCallback((): void => setTagRevision((value) => value + 1), []);
  const refreshTrash = useCallback((): void => setTrashRevision((value) => value + 1), []);
  const refreshNotes = useCallback((): void => setNotesRevision((value) => value + 1), []);

  useEffect((): void => {
    try {
      setViewState(window.localStorage.getItem("notes-view") === "list" ? "list" : "grid");
    } catch {
      setStorageError("Your saved view preference could not be read in this browser.");
    }
  }, []);

  useEffect((): (() => void) => {
    let active = true;
    setCategoriesLoading(true);
    setCategoriesError("");
    listCategories().then(
      (data): void => { if (active) { setCategories(data); setCategoriesLoading(false); } },
      (error: unknown): void => {
        if (active) {
          setCategoriesError(error instanceof NoteServiceError ? error.message : "Could not load categories.");
          setCategoriesLoading(false);
        }
      }
    );
    return (): void => { active = false; };
  }, [categoryRevision]);

  useEffect((): (() => void) => {
    let active = true;
    setTagsLoading(true);
    setTagsError("");
    listTags().then(
      (data): void => { if (active) { setTags(data); setTagsLoading(false); } },
      (error: unknown): void => {
        if (active) {
          setTagsError(error instanceof NoteServiceError ? error.message : "Could not load tags.");
          setTagsLoading(false);
        }
      }
    );
    return (): void => { active = false; };
  }, [tagRevision]);

  function setView(next: NoteViewMode): void {
    setViewState(next);
    try {
      window.localStorage.setItem("notes-view", next);
      setStorageError("");
    } catch {
      setStorageError("Your view preference could not be saved in this browser.");
    }
  }

  return (
    <WorkspaceContext.Provider value={{
      categories, tags, categoriesLoading, tagsLoading, categoriesError, tagsError,
      refreshCategories, refreshTags, trashRevision, refreshTrash, notesRevision, refreshNotes, view, setView
    }}>
      {storageError && <p className="error" role="alert">{storageError}</p>}
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const value = useContext(WorkspaceContext);
  if (!value) {
    throw new Error("Workspace context requires its provider");
  }
  return value;
}
