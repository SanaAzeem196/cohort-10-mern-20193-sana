import DOMPurify from "dompurify";
import { Color } from "@tiptap/extension-color";
import { FontFamily, FontSize, TextStyle } from "@tiptap/extension-text-style";
import { Underline } from "@tiptap/extension-underline";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useState } from "react";
import type { ReactElement } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { createNote, getNote, updateNote, NoteServiceError } from "../services/noteService";

export function NoteEditorPage(): ReactElement {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const category = new URLSearchParams(location.search).get("category");
  const [title, setTitle] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(Boolean(id));
  const [saving, setSaving] = useState<boolean>(false);

  const editor = useEditor({
    extensions: [
      StarterKit,
      Underline,
      TextStyle,
      Color,
      FontFamily,
      FontSize
    ],
    content: "",
    editorProps: {
      attributes: {
        class: "note-editor",
        "aria-label": "Note content"
      }
    }
  });

  useEffect((): (() => void) | undefined => {
    if (!id || !editor) {
      return;
    }
    let active = true;
    getNote(id).then(
      (note): void => {
        if (active) {
          setTitle(note.title);
          editor.commands.setContent(DOMPurify.sanitize(note.content));
          setLoading(false);
        }
      },
      (caught: unknown): void => {
        if (active) {
          setError(caught instanceof NoteServiceError ? caught.message : "Could not load the note.");
          setLoading(false);
        }
      }
    );
    return (): void => {
      active = false;
    };
  }, [editor, id]);

  async function handleSave(): Promise<void> {
    if (!editor) {
      return;
    }
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError("Enter a title.");
      return;
    }
    const content = DOMPurify.sanitize(editor.getHTML());
    setError("");
    setSaving(true);
    try {
      if (id) {
        await updateNote(id, { title: trimmedTitle, content });
      } else {
        await createNote({ title: trimmedTitle, content, ...(category ? { category } : {}) });
      }
      navigate("/notes", { replace: true });
    } catch (caught: unknown) {
      setError(caught instanceof NoteServiceError ? caught.message : "Could not save the note.");
    } finally {
      setSaving(false);
    }
  }

  function handleCancel(): void {
    navigate("/notes", { replace: true });
  }

  if (loading) {
    return <section className="card"><p role="status">Loading note...</p></section>;
  }

  return (
    <section className="card editor-page">
      <h1>{id ? "Edit note" : "Create note"}</h1>
      {error && <p className="error" role="alert">{error}</p>}
      <label>
        Title
        <input
          type="text"
          value={title}
          maxLength={200}
          onChange={(event): void => setTitle(event.target.value)}
        />
      </label>
      {editor && (
        <div className="editor-toolbar" aria-label="Formatting tools">
          <button type="button" onClick={(): boolean => editor.chain().focus().toggleBold().run()} aria-pressed={editor.isActive("bold")}>Bold</button>
          <button type="button" onClick={(): boolean => editor.chain().focus().toggleItalic().run()} aria-pressed={editor.isActive("italic")}>Italic</button>
          <button type="button" onClick={(): boolean => editor.chain().focus().toggleUnderline().run()} aria-pressed={editor.isActive("underline")}>Underline</button>
          <button type="button" onClick={(): boolean => editor.chain().focus().toggleBulletList().run()} aria-pressed={editor.isActive("bulletList")}>Bulleted list</button>
          <button type="button" onClick={(): boolean => editor.chain().focus().toggleOrderedList().run()} aria-pressed={editor.isActive("orderedList")}>Numbered list</button>
          <label>
            Font
            <select
              aria-label="Font family"
              onChange={(event): boolean => editor.chain().focus().setFontFamily(event.target.value).run()}
              defaultValue=""
            >
              <option value="">Default</option>
              <option value="Arial">Arial</option>
              <option value="Georgia">Georgia</option>
              <option value="Courier New">Courier New</option>
            </select>
          </label>
          <label>
            Size
            <select
              aria-label="Font size"
              onChange={(event): boolean => editor.chain().focus().setFontSize(event.target.value).run()}
              defaultValue=""
            >
              <option value="">Default</option>
              <option value="12px">12px</option>
              <option value="16px">16px</option>
              <option value="20px">20px</option>
              <option value="24px">24px</option>
            </select>
          </label>
          <label>
            Color
            <input
              type="color"
              aria-label="Text color"
              defaultValue="#1e293b"
              onChange={(event): boolean => editor.chain().focus().setColor(event.target.value).run()}
            />
          </label>
        </div>
      )}
      <EditorContent editor={editor} />
      <div className="editor-actions">
        <button type="button" onClick={(): void => { void handleSave(); }} disabled={saving || loading}>
          {saving ? "Saving..." : "Save"}
        </button>
        <button type="button" className="secondary-button" onClick={handleCancel} disabled={saving}>Cancel</button>
      </div>
    </section>
  );
}
