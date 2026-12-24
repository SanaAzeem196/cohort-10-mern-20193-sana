import type { Editor } from "@tiptap/react";
import type { ReactElement } from "react";

interface EditorToolbarProps {
  editor: Editor;
  disabled: boolean;
}

export function EditorToolbar({ editor, disabled }: EditorToolbarProps): ReactElement {
  const attributes: { fontFamily?: string; fontSize?: string; color?: string } = editor.getAttributes("textStyle");
  const customFont = attributes.fontFamily && !["Georgia", "Courier New", "Dancing Script"].includes(attributes.fontFamily)
    ? attributes.fontFamily : null;
  const customSize = attributes.fontSize && !["12px", "20px", "28px"].includes(attributes.fontSize)
    ? attributes.fontSize : null;
  return (
    <div className="editor-toolbar" role="toolbar" aria-label="Formatting tools">
      <button type="button" disabled={disabled} onClick={(): void => { editor.chain().focus().toggleBold().run(); }} aria-pressed={editor.isActive("bold")}><strong>Bold</strong></button>
      <button type="button" disabled={disabled} onClick={(): void => { editor.chain().focus().toggleItalic().run(); }} aria-pressed={editor.isActive("italic")}><em>Italic</em></button>
      <button type="button" disabled={disabled} onClick={(): void => { editor.chain().focus().toggleUnderline().run(); }} aria-pressed={editor.isActive("underline")}><u>Underline</u></button>
      <button type="button" disabled={disabled} onClick={(): void => { editor.chain().focus().toggleBulletList().run(); }} aria-pressed={editor.isActive("bulletList")}>Bulleted list</button>
      <button type="button" disabled={disabled} onClick={(): void => { editor.chain().focus().toggleOrderedList().run(); }} aria-pressed={editor.isActive("orderedList")}>Numbered list</button>
      <label>Font
        <select aria-label="Font family" disabled={disabled} value={attributes.fontFamily ?? ""}
          onChange={(event): void => {
            if (event.target.value) { editor.chain().focus().setFontFamily(event.target.value).run(); }
            else { editor.chain().focus().unsetFontFamily().run(); }
          }}>
          <option value="">Default</option>
          <option value="Georgia">Serif</option>
          <option value="Courier New">Monospace</option>
          <option value="Dancing Script">Script</option>
          {customFont && <option value={customFont}>{customFont}</option>}
        </select>
      </label>
      <label>Size
        <select aria-label="Font size" disabled={disabled} value={attributes.fontSize ?? ""}
          onChange={(event): void => {
            if (event.target.value) { editor.chain().focus().setFontSize(event.target.value).run(); }
            else { editor.chain().focus().unsetFontSize().run(); }
          }}>
          <option value="12px">Small</option>
          <option value="">Default</option>
          <option value="20px">Large</option>
          <option value="28px">Huge</option>
          {customSize && <option value={customSize}>{customSize}</option>}
        </select>
      </label>
      <label>Color
        <input type="color" aria-label="Text color" disabled={disabled}
          value={/^#[0-9a-f]{6}$/i.test(attributes.color ?? "") ? attributes.color : "#2c533e"}
          onChange={(event): void => { editor.chain().focus().setColor(event.target.value).run(); }} />
      </label>
    </div>
  );
}
