import DOMPurify from "dompurify";
import { Color } from "@tiptap/extension-color";
import { FontFamily, FontSize, TextStyle } from "@tiptap/extension-text-style";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { ArrowLeft, Check, ChevronDown, Folder, Leaf, Pin, PlusCircle, Tag, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, ReactElement } from "react";
import { useBlocker, useLocation, useNavigate, useParams } from "react-router-dom";
import { Card } from "../components/Card";
import { EditorToolbar } from "../components/EditorToolbar";
import { Modal } from "../components/Modal";
import { useAuth } from "../context/AuthContext";
import { createCategory, createNote, getNote, listCategories, NoteServiceError, updateNote } from "../services/noteService";
import type { Category } from "../services/noteService";
import { countNoteCharacters, countNoteWords, extractNoteText, validateNoteContent } from "../utils/noteText";

interface EditorValues {
  title: string;
  content: string;
  category: string | null;
  tags: string[];
  pinned: boolean;
}

function lastSaved(date: string, now: number): string {
  const timestamp = Date.parse(date);
  if (!Number.isFinite(timestamp)) {
    return "Last saved time unavailable";
  }
  const minutes = Math.max(0, Math.floor((now - timestamp) / 60000));
  if (minutes === 0) { return "Last saved just now"; }
  if (minutes < 60) { return `Last saved ${minutes} min ago`; }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) { return `Last saved ${hours} hr ago`; }
  return `Last saved ${Math.floor(hours / 24)} days ago`;
}

export function NoteEditorPage(): ReactElement {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { state: auth } = useAuth();
  const defaultCategory = auth.status === "ready" ? auth.user?.settings.defaultCategory ?? null : null;
  const autosaveEnabled = auth.status === "ready" && auth.user?.settings.autosave === true;
  const search = new URLSearchParams(location.search);
  const initialValues: EditorValues = {
    title: "", content: "<p></p>", category: id ? null : search.has("category") ? search.get("category") : defaultCategory,
    tags: [], pinned: false
  };
  const [values, setValues] = useState<EditorValues>(initialValues);
  const baseline = useRef<EditorValues>(initialValues);
  const allowNavigation = useRef(false);
  const saveInFlight = useRef(false);
  const mounted = useRef(true);
  const categoryMenu = useRef<HTMLDetailsElement>(null);
  const [tagInput, setTagInput] = useState("");
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState("");
  const [categoryRevision, setCategoryRevision] = useState(0);
  const [categoryDialog, setCategoryDialog] = useState(false);
  const [categoryName, setCategoryName] = useState("");
  const [categoryError, setCategoryError] = useState("");
  const [creatingCategory, setCreatingCategory] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(Boolean(id));
  const [saving, setSaving] = useState(false);
  const [failedAutosave, setFailedAutosave] = useState("");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const dirty = JSON.stringify(values) !== JSON.stringify(baseline.current) || tagInput.trim().length > 0;
  const blocker = useBlocker(() => !allowNavigation.current && (dirty || saving || creatingCategory));

  const editor = useEditor({
    extensions: [StarterKit, TextStyle, Color, FontFamily, FontSize],
    content: "",
    shouldRerenderOnTransaction: true,
    onUpdate: ({ editor: current }): void => {
      setValues((previous) => ({ ...previous, content: current.getHTML() }));
    },
    editorProps: { attributes: { class: "note-editor", "aria-label": "Note content" } }
  });

  useEffect((): (() => void) => {
    let active = true;
    setCategoriesLoading(true);
    setCategoriesError("");
    listCategories().then(
      (data): void => { if (active) { setCategories(data); setCategoriesLoading(false); } },
      (caught: unknown): void => {
        if (active) {
          setCategoriesError(caught instanceof NoteServiceError ? caught.message : "Could not load categories.");
          setCategoriesLoading(false);
        }
      }
    );
    return (): void => { active = false; };
  }, [categoryRevision]);

  useEffect((): (() => void) | undefined => {
    if (!id || !editor) { return; }
    let active = true;
    getNote(id).then(
      (note): void => {
        if (active) {
          editor.commands.setContent(DOMPurify.sanitize(note.content));
          const loaded: EditorValues = {
            title: note.title, content: editor.getHTML(), category: note.category ?? null,
            tags: note.tags ?? [], pinned: note.pinned ?? false
          };
          baseline.current = loaded;
          setValues(loaded);
          setSavedAt(note.updatedAt);
          setLoading(false);
        }
      },
      (caught: unknown): void => {
        if (active) {
          setLoadError(caught instanceof NoteServiceError ? caught.message : "Could not load the note.");
          setLoading(false);
        }
      }
    );
    return (): void => { active = false; };
  }, [editor, id]);

  useEffect((): (() => void) | undefined => {
    if (!dirty && !saving && !creatingCategory) { return; }
    function beforeUnload(event: BeforeUnloadEvent): void {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", beforeUnload);
    return (): void => window.removeEventListener("beforeunload", beforeUnload);
  }, [dirty, saving, creatingCategory]);

  useEffect((): (() => void) => {
    const timer = window.setInterval((): void => setNow(Date.now()), 60000);
    return (): void => window.clearInterval(timer);
  }, []);

  useEffect((): void => { editor?.setEditable(!saving); }, [editor, saving]);
  useEffect((): (() => void) => {
    mounted.current = true;
    return (): void => { mounted.current = false; };
  }, []);

  function addTag(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key !== "Enter") { return; }
    event.preventDefault();
    const tag = tagInput.trim().toLowerCase();
    if (!tag || tag.length > 30 || /\s/u.test(tag)) {
      setError("Tags must be 1 to 30 characters without spaces.");
    } else if (values.tags.includes(tag)) {
      setError("This tag has already been added.");
    } else if (values.tags.length >= 10) {
      setError("A note can have at most 10 tags.");
    } else {
      setValues((previous) => ({ ...previous, tags: [...previous.tags, tag] }));
      setTagInput("");
      setError("");
    }
  }

  async function handleCreateCategory(): Promise<void> {
    const name = categoryName.trim();
    if (!name || name.length > 30) {
      setCategoryError("Enter a category name of 1 to 30 characters.");
      return;
    }
    setCreatingCategory(true);
    setCategoryError("");
    try {
      const created = await createCategory(name);
      setCategories((previous) => [...previous, created]);
      setValues((previous) => ({ ...previous, category: created._id }));
      setCategoryDialog(false);
      setCategoryName("");
    } catch (caught: unknown) {
      setCategoryError(caught instanceof NoteServiceError ? caught.message : "Could not create the category.");
    } finally {
      setCreatingCategory(false);
    }
  }

  const { content, characters, words } = useMemo(() => {
    const sanitized = DOMPurify.sanitize(values.content);
    const text = extractNoteText(sanitized);
    return { content: sanitized, characters: countNoteCharacters(text), words: countNoteWords(text) };
  }, [values.content]);

  useEffect((): (() => void) | undefined => {
    const snapshotKey = JSON.stringify(values);
    if (!id || !autosaveEnabled || !editor || loading || loadError || saving || creatingCategory ||
        blocker.state === "blocked" || !dirty || tagInput.trim() || !values.title.trim() ||
        categoriesLoading || categoriesError || failedAutosave === snapshotKey ||
        (values.category && !categories.some((item) => item._id === values.category)) ||
        validateNoteContent(content, characters)) return;
    const snapshot = values;
    const timer = window.setTimeout((): void => {
      if (saveInFlight.current) return;
      saveInFlight.current = true;
      setSaving(true);
      setError("");
      updateNote(id, { ...snapshot, title: snapshot.title.trim(), content }).then(
        (saved): void => {
          if (mounted.current) {
            baseline.current = snapshot;
            setSavedAt(saved.updatedAt);
            setFailedAutosave("");
          }
        },
        (caught: unknown): void => {
          if (mounted.current) {
            setFailedAutosave(snapshotKey);
            setError(caught instanceof NoteServiceError ? `Autosave failed: ${caught.message}` : "Autosave failed. Please save manually.");
          }
        }
      ).finally((): void => {
        saveInFlight.current = false;
        if (mounted.current) setSaving(false);
      });
    }, 2000);
    return (): void => window.clearTimeout(timer);
  }, [id, autosaveEnabled, editor, loading, loadError, saving, creatingCategory, blocker.state, dirty,
    tagInput, values, categoriesLoading, categoriesError, categories, failedAutosave, content, characters]);

  async function handleSave(): Promise<void> {
    if (!editor || saveInFlight.current || saving || loading || loadError) { return; }
    const title = values.title.trim();
    if (!title) { setError("Enter a title."); return; }
    if (tagInput.trim()) { setError("Press Enter to add the tag before saving."); return; }
    if (categoriesLoading || categoriesError) { setError("Load categories before saving."); return; }
    if (values.category && !categories.some((item) => item._id === values.category)) {
      setError("Select an available category before saving.");
      return;
    }
    const contentError = validateNoteContent(content, characters);
    if (contentError) { setError(contentError); return; }
    setError("");
    saveInFlight.current = true;
    setSaving(true);
    try {
      const input = { ...values, title, content };
      if (id) { await updateNote(id, input); }
      else { await createNote(input); }
      allowNavigation.current = true;
      if (blocker.state === "blocked") { blocker.reset(); }
      await navigate("/notes", { replace: true, state: { notice: id ? "Note saved" : "Note created" } });
    } catch (caught: unknown) {
      setError(caught instanceof NoteServiceError ? caught.message : "Could not save the note.");
    } finally {
      saveInFlight.current = false;
      setSaving(false);
    }
  }

  if (loading) {
    return <section className="card"><p role="status">Loading note...</p></section>;
  }
  if (loadError) {
    return <section className="card"><p className="error" role="alert">{loadError}</p>
      <button type="button" onClick={(): void => { void navigate("/notes"); }}>Back to notes</button></section>;
  }
  const category = categories.find((item) => item._id === values.category);

  return (
    <section className="editor-page">
      <div className="editor-page__header">
        <button type="button" className="button button--secondary" disabled={saving} onClick={(): void => { void navigate("/notes"); }}><ArrowLeft size={16} /> Back</button>
        <h1><Leaf aria-hidden="true" /> {id ? "Edit note" : "New note"}</h1>
        <button type="button" className="editor-page__pin" aria-pressed={values.pinned} disabled={saving}
          onClick={(): void => setValues((previous) => ({ ...previous, pinned: !previous.pinned }))}>
          <Pin size={16} fill={values.pinned ? "currentColor" : "none"} /> Pin note
        </button>
        <details ref={categoryMenu} className="editor-page__category">
          <summary aria-label={`Category: ${category?.name ?? (values.category ? "Unavailable" : "None")}`}>
            <Folder size={15} /> Category: {category?.name ?? (values.category ? "Unavailable" : "None")} <ChevronDown size={14} />
          </summary>
          <div className="editor-page__category-menu">
            {categoriesLoading && <p role="status">Loading categories...</p>}
            {!categoriesLoading && !categoriesError && <>
              <button type="button" disabled={saving} aria-pressed={values.category === null} onClick={(): void => {
                setValues((previous) => ({ ...previous, category: null }));
                if (categoryMenu.current) { categoryMenu.current.open = false; }
              }}><Folder size={15} /> None {values.category === null && <Check size={15} />}</button>
              {categories.map((item) => <button key={item._id} type="button" disabled={saving}
                aria-pressed={values.category === item._id} onClick={(): void => {
                  setValues((previous) => ({ ...previous, category: item._id }));
                  if (categoryMenu.current) { categoryMenu.current.open = false; }
                }}><Folder size={15} /> {item.name} {values.category === item._id && <Check size={15} />}</button>)}
              <button type="button" disabled={saving} onClick={(): void => {
                if (categoryMenu.current) { categoryMenu.current.open = false; }
                setCategoryDialog(true);
              }}><PlusCircle size={15} /> Add New Category...</button>
            </>}
          </div>
        </details>
        <div className="editor-page__tags">
          <label htmlFor="note-tag"><Tag size={15} /> Tags</label>
          <div className="editor-page__tag-list">
            {values.tags.map((tag) => <span className="editor-page__tag" key={tag}>#{tag}
              <button type="button" aria-label={`Remove tag ${tag}`} disabled={saving}
                onClick={(): void => setValues((previous) => ({ ...previous, tags: previous.tags.filter((item) => item !== tag) }))}><X size={13} /></button>
            </span>)}
            <input id="note-tag" placeholder="Add tag +" value={tagInput} maxLength={30} disabled={saving}
              onChange={(event): void => setTagInput(event.target.value)} onKeyDown={addTag} />
          </div>
        </div>
      </div>
      {categoriesLoading && <p role="status">Loading categories...</p>}
      {categoriesError && <p className="error" role="alert">{categoriesError} <button type="button" onClick={(): void => setCategoryRevision((value) => value + 1)}>Retry categories</button></p>}
      <Card className="editor-page__card">
        {error && <p id="editor-error" className="error" role="alert">{error}</p>}
        <div className="editor-page__title"><label htmlFor="note-title">Title</label>
          <span><Leaf size={17} aria-hidden="true" /><input id="note-title" value={values.title} maxLength={200} disabled={saving}
            aria-invalid={error === "Enter a title."} aria-describedby={error === "Enter a title." ? "editor-error" : undefined}
            onChange={(event): void => setValues((previous) => ({ ...previous, title: event.target.value }))} />
            {category && <span className="editor-page__category-badge">{category.name}</span>}
          </span>
        </div>
        {editor && <EditorToolbar editor={editor} disabled={saving} />}
        <span className="editor-page__content-label">Content</span>
        <div id="note-content"><EditorContent editor={editor} /></div>
        <div className="editor-page__footer">
          <div className="editor-page__counts">
            <span>Words: {words}</span>
            <span>Characters: {characters.toLocaleString("en-US")} / 50,000</span>
            <span>{savedAt ? <><Check size={15} /> {lastSaved(savedAt, now)}</> : "Not saved yet"}</span>
          </div>
          <div className="editor-page__actions">
            <button type="button" className="button button--secondary" disabled={saving} onClick={(): void => { void navigate("/notes"); }}>Cancel</button>
            <button type="button" className="button button--primary" disabled={saving || categoriesLoading}
              onClick={(): void => { void handleSave(); }}>{saving ? "Saving..." : id ? "Save Changes" : "Create Note"}</button>
          </div>
        </div>
      </Card>
      <Modal open={categoryDialog} title="Add New Category" onClose={(): void => { if (!creatingCategory) { setCategoryDialog(false); setCategoryError(""); } }}
        footer={<>
          <button type="button" className="button button--secondary" disabled={creatingCategory} onClick={(): void => { setCategoryDialog(false); setCategoryError(""); }}>Cancel</button>
          <button type="button" className="button button--primary" disabled={creatingCategory} onClick={(): void => { void handleCreateCategory(); }}>
            {creatingCategory ? "Creating..." : "Add Category"}
          </button>
        </>}>
        <label>Category name <input value={categoryName} maxLength={30} disabled={creatingCategory} onChange={(event): void => setCategoryName(event.target.value)} /></label>
        {categoryError && <p className="error" role="alert">{categoryError}</p>}
      </Modal>
      <Modal open={blocker.state === "blocked"} title="Discard unsaved changes?"
        onClose={(): void => { if (blocker.state === "blocked") { blocker.reset(); } }}
        footer={<>
          <button type="button" className="button button--secondary" onClick={(): void => { if (blocker.state === "blocked") { blocker.reset(); } }}>Keep editing</button>
          <button type="button" className="button button--danger" disabled={saving || creatingCategory}
            onClick={(): void => { if (blocker.state === "blocked") { blocker.proceed(); } }}>Discard changes</button>
        </>}>
        <p>Your changes have not been saved.</p>
      </Modal>
    </section>
  );
}
