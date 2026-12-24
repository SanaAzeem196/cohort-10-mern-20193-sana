import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "../src/App";
import * as authService from "../src/services/authService";
import * as noteService from "../src/services/noteService";
import type { Note } from "../src/types/note";

jest.mock("../src/services/authService", () => ({
  AuthServiceError: class AuthServiceError extends Error {},
  getCurrentUser: jest.fn(), login: jest.fn(), register: jest.fn(), logout: jest.fn()
}));
jest.mock("../src/services/noteService", () => ({
  NoteServiceError: class NoteServiceError extends Error {},
  listNotifications: (): Promise<object> => Promise.resolve({ notifications: [], count: 0 }),
  listNotes: jest.fn(), listNotesPage: jest.fn(), listCategories: jest.fn(), listTags: jest.fn(),
  getNote: jest.fn(), createNote: jest.fn(), updateNote: jest.fn(), deleteNote: jest.fn(),
  createCategory: jest.fn()
}));

const user = { id: "123", name: "Example", email: "example@example.com", phone: "", location: "", avatar: null,
  createdAt: "2026-01-01T00:00:00.000Z", settings: { autosave: false, defaultCategory: null } };
const category = { _id: "category-1", name: "Projects", color: "#2C533E" };
const note = {
  _id: "note-1", title: "Existing note", content: "<p>Existing content</p>", user: "123",
  category: "category-1", tags: ["planning"], pinned: true,
  createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z"
};

beforeEach((): void => {
  jest.resetAllMocks();
  window.history.replaceState({}, "", "/");
  jest.mocked(authService.getCurrentUser).mockResolvedValue(user);
  jest.mocked(noteService.listNotesPage).mockResolvedValue({ notes: [], total: 0 });
  jest.mocked(noteService.listCategories).mockResolvedValue([category]);
  jest.mocked(noteService.listTags).mockResolvedValue([]);
  jest.mocked(noteService.createNote).mockResolvedValue(note);
  jest.mocked(noteService.updateNote).mockResolvedValue(note);
  jest.mocked(noteService.getNote).mockResolvedValue(note);
});

test("creates a note, validates its title, and announces success", async (): Promise<void> => {
  window.history.replaceState({}, "", "/notes/new");
  render(<App />);
  expect(await screen.findByRole("heading", { name: "New note" })).toBeInTheDocument();
  const create = await screen.findByRole("button", { name: "Create Note" });
  await waitFor(() => expect(create).toBeEnabled());
  fireEvent.click(create);
  expect(screen.getByRole("alert")).toHaveTextContent("Enter a title.");
  fireEvent.change(screen.getByLabelText("Title"), { target: { value: "New note" } });
  fireEvent.click(create);
  expect(await screen.findByText("Note created")).toBeInTheDocument();
  expect(noteService.createNote).toHaveBeenCalledWith({
    title: "New note", content: "<p></p>", category: null, tags: [], pinned: false
  });
});

test("saves the category selected when opening a new note", async (): Promise<void> => {
  window.history.replaceState({}, "", "/notes/new?category=category-1");
  render(<App />);
  fireEvent.change(await screen.findByLabelText("Title"), { target: { value: "Categorized note" } });
  await screen.findByLabelText("Category: Projects");
  fireEvent.click(screen.getByRole("button", { name: "Create Note" }));
  await screen.findByText("Note created");
  expect(noteService.createNote).toHaveBeenCalledWith(expect.objectContaining({ category: "category-1" }));
});

test("uses the default category unless an explicit new-note category is provided", async (): Promise<void> => {
  jest.mocked(authService.getCurrentUser).mockResolvedValue({
    ...user, settings: { autosave: false, defaultCategory: category._id }
  });
  window.history.replaceState({}, "", "/notes/new");
  const first = render(<App />);
  expect(await screen.findByLabelText("Category: Projects")).toBeInTheDocument();
  first.unmount();
  window.history.replaceState({}, "", "/notes/new?category=another");
  render(<App />);
  expect(await screen.findByLabelText("Category: Unavailable")).toBeInTheDocument();
});

test("autosaves an existing note but never creates a new note automatically", async (): Promise<void> => {
  jest.mocked(authService.getCurrentUser).mockResolvedValue({
    ...user, settings: { autosave: true, defaultCategory: null }
  });
  window.history.replaceState({}, "", "/notes/edit/note-1");
  const first = render(<App />);
  const title = await screen.findByDisplayValue("Existing note");
  await screen.findByLabelText("Category: Projects");
  jest.useFakeTimers();
  fireEvent.change(title, { target: { value: "Autosaved note" } });
  await act(async (): Promise<void> => { await jest.advanceTimersByTimeAsync(2000); });
  expect(noteService.updateNote).toHaveBeenCalledWith("note-1", expect.objectContaining({ title: "Autosaved note" }));
  first.unmount();
  jest.useRealTimers();
  window.history.replaceState({}, "", "/notes/new");
  render(<App />);
  fireEvent.change(await screen.findByLabelText("Title"), { target: { value: "New draft" } });
  jest.useFakeTimers();
  await act(async (): Promise<void> => { await jest.advanceTimersByTimeAsync(4000); });
  expect(noteService.createNote).not.toHaveBeenCalled();
  jest.useRealTimers();
});

test("keeps failed autosave edits unsaved without retrying indefinitely", async (): Promise<void> => {
  jest.mocked(authService.getCurrentUser).mockResolvedValue({
    ...user, settings: { autosave: true, defaultCategory: null }
  });
  jest.mocked(noteService.updateNote).mockRejectedValue(new noteService.NoteServiceError("Cannot reach the server."));
  window.history.replaceState({}, "", "/notes/edit/note-1");
  render(<App />);
  const title = await screen.findByDisplayValue("Existing note");
  await screen.findByLabelText("Category: Projects");
  jest.useFakeTimers();
  fireEvent.change(title, { target: { value: "Unsaved note" } });
  await act(async (): Promise<void> => { await jest.advanceTimersByTimeAsync(2000); });
  expect(screen.getByRole("alert")).toHaveTextContent("Autosave failed");
  await act(async (): Promise<void> => { await jest.advanceTimersByTimeAsync(6000); });
  expect(noteService.updateNote).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(screen.getByRole("dialog", { name: "Discard unsaved changes?" })).toBeInTheDocument();
  jest.useRealTimers();
});

test("does not autosave an existing note when autosave is disabled", async (): Promise<void> => {
  window.history.replaceState({}, "", "/notes/edit/note-1");
  render(<App />);
  const title = await screen.findByDisplayValue("Existing note");
  await screen.findByLabelText("Category: Projects");
  jest.useFakeTimers();
  fireEvent.change(title, { target: { value: "Manual draft" } });
  await act(async (): Promise<void> => { await jest.advanceTimersByTimeAsync(5000); });
  expect(noteService.updateNote).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(screen.getByRole("dialog", { name: "Discard unsaved changes?" })).toBeInTheDocument();
  jest.useRealTimers();
});

test("waits for a valid title and an entered tag before autosaving", async (): Promise<void> => {
  jest.mocked(authService.getCurrentUser).mockResolvedValue({
    ...user, settings: { autosave: true, defaultCategory: null }
  });
  window.history.replaceState({}, "", "/notes/edit/note-1");
  render(<App />);
  const title = await screen.findByDisplayValue("Existing note");
  await screen.findByLabelText("Category: Projects");
  jest.useFakeTimers();
  fireEvent.change(title, { target: { value: " " } });
  await act(async (): Promise<void> => { await jest.advanceTimersByTimeAsync(3000); });
  expect(noteService.updateNote).not.toHaveBeenCalled();
  fireEvent.change(title, { target: { value: "Valid title" } });
  const tag = screen.getByLabelText("Tags");
  fireEvent.change(tag, { target: { value: "newtag" } });
  await act(async (): Promise<void> => { await jest.advanceTimersByTimeAsync(3000); });
  expect(noteService.updateNote).not.toHaveBeenCalled();
  fireEvent.keyDown(tag, { key: "Enter" });
  await act(async (): Promise<void> => { await jest.advanceTimersByTimeAsync(1999); });
  expect(noteService.updateNote).not.toHaveBeenCalled();
  await act(async (): Promise<void> => { await jest.advanceTimersByTimeAsync(1); });
  expect(noteService.updateNote).toHaveBeenCalledWith("note-1", expect.objectContaining({
    title: "Valid title", tags: ["planning", "newtag"]
  }));
  jest.useRealTimers();
});

test("prevents duplicate saves and discarding while an autosave is pending", async (): Promise<void> => {
  jest.mocked(authService.getCurrentUser).mockResolvedValue({
    ...user, settings: { autosave: true, defaultCategory: null }
  });
  let resolveSave: (value: Note) => void = (): void => { throw new Error("Autosave was not started."); };
  const pending = new Promise<Note>((resolve) => { resolveSave = resolve; });
  jest.mocked(noteService.updateNote).mockReturnValue(pending);
  window.history.replaceState({}, "", "/notes/edit/note-1");
  render(<App />);
  const title = await screen.findByDisplayValue("Existing note");
  await screen.findByLabelText("Category: Projects");
  jest.useFakeTimers();
  fireEvent.change(title, { target: { value: "Saving draft" } });
  await act(async (): Promise<void> => { await jest.advanceTimersByTimeAsync(2000); });
  expect(screen.getByRole("button", { name: "Saving..." })).toBeDisabled();
  expect(title).toBeDisabled();
  await act(async (): Promise<void> => { await jest.advanceTimersByTimeAsync(5000); });
  expect(noteService.updateNote).toHaveBeenCalledTimes(1);
  const unload = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(unload);
  expect(unload.defaultPrevented).toBe(true);
  await act(async (): Promise<void> => { resolveSave({ ...note, title: "Saving draft" }); await pending; });
  expect(screen.getByRole("button", { name: "Save Changes" })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(screen.queryByRole("dialog", { name: "Discard unsaved changes?" })).not.toBeInTheDocument();
  jest.useRealTimers();
});

test("loads an existing note and cancels without losing it", async (): Promise<void> => {
  window.history.replaceState({}, "", "/notes/note-1");
  render(<App />);
  expect(await screen.findByDisplayValue("Existing note")).toBeInTheDocument();
  expect(noteService.getNote).toHaveBeenCalledWith("note-1");
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(await screen.findByRole("heading", { name: "My Notes" })).toBeInTheDocument();
});

test("updates an existing note with its metadata", async (): Promise<void> => {
  window.history.replaceState({}, "", "/notes/note-1");
  render(<App />);
  const title = await screen.findByDisplayValue("Existing note");
  await screen.findByLabelText("Category: Projects");
  fireEvent.change(title, { target: { value: "Updated note" } });
  fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
  expect(await screen.findByText("Note saved")).toBeInTheDocument();
  expect(noteService.updateNote).toHaveBeenCalledWith("note-1", {
    title: "Updated note", content: "<p>Existing content</p>", category: "category-1", tags: ["planning"], pinned: true
  });
});

test("shows an existing-note load error without permitting a save", async (): Promise<void> => {
  jest.mocked(noteService.getNote).mockRejectedValue(new noteService.NoteServiceError("Could not load the note."));
  window.history.replaceState({}, "", "/notes/missing");
  render(<App />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not load the note.");
  expect(screen.queryByRole("button", { name: "Save Changes" })).not.toBeInTheDocument();
});

test("creates a category, adds and removes tags, and toggles pin", async (): Promise<void> => {
  const created = { _id: "category-2", name: "Research", color: "#2C533E" };
  jest.mocked(noteService.createCategory).mockResolvedValue(created);
  window.history.replaceState({}, "", "/notes/new");
  render(<App />);
  fireEvent.click(await screen.findByLabelText("Category: None"));
  fireEvent.click(await screen.findByRole("button", { name: "Add New Category..." }));
  const dialog = screen.getByRole("dialog", { name: "Add New Category" });
  fireEvent.change(within(dialog).getByLabelText("Category name"), { target: { value: "Research" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Add Category" }));
  await screen.findByLabelText("Category: Research");
  const tags = screen.getByLabelText("Tags");
  fireEvent.change(tags, { target: { value: "Alpha" } });
  fireEvent.keyDown(tags, { key: "Enter" });
  expect(screen.getByText("#alpha")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Remove tag alpha" }));
  fireEvent.change(tags, { target: { value: "Beta" } });
  fireEvent.keyDown(tags, { key: "Enter" });
  fireEvent.click(screen.getByRole("button", { name: "Pin note" }));
  fireEvent.change(screen.getByLabelText("Title"), { target: { value: "New note" } });
  fireEvent.click(screen.getByRole("button", { name: "Create Note" }));
  await screen.findByText("Note created");
  expect(noteService.createNote).toHaveBeenCalledWith(expect.objectContaining({
    category: "category-2", tags: ["beta"], pinned: true
  }));
});

test("selects an existing category and reports category creation errors", async (): Promise<void> => {
  jest.mocked(noteService.createCategory).mockRejectedValue(new noteService.NoteServiceError("A category with this name already exists."));
  window.history.replaceState({}, "", "/notes/new");
  render(<App />);
  fireEvent.click(await screen.findByLabelText("Category: None"));
  fireEvent.click(await screen.findByRole("button", { name: "Projects" }));
  expect(screen.getByLabelText("Category: Projects")).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText("Category: Projects"));
  fireEvent.click(screen.getByRole("button", { name: "Add New Category..." }));
  const dialog = screen.getByRole("dialog", { name: "Add New Category" });
  fireEvent.change(within(dialog).getByLabelText("Category name"), { target: { value: "Projects" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Add Category" }));
  expect(await within(dialog).findByRole("alert")).toHaveTextContent("already exists");
});

test("formatting controls update the editor's active formatting", async (): Promise<void> => {
  window.history.replaceState({}, "", "/notes/new");
  render(<App />);
  const bold = await screen.findByRole("button", { name: "Bold" });
  fireEvent.click(bold);
  await waitFor(() => expect(bold).toHaveAttribute("aria-pressed", "true"));
  fireEvent.click(bold);
  await waitFor(() => expect(bold).toHaveAttribute("aria-pressed", "false"));
  fireEvent.change(screen.getByLabelText("Font family"), { target: { value: "Georgia" } });
  await waitFor(() => expect(screen.getByLabelText("Font family")).toHaveValue("Georgia"));
});

test("blocks navigation for edits and allows the user to keep or discard them", async (): Promise<void> => {
  window.history.replaceState({}, "", "/notes/new");
  render(<App />);
  fireEvent.change(await screen.findByLabelText("Title"), { target: { value: "Draft" } });
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  let dialog = await screen.findByRole("dialog", { name: "Discard unsaved changes?" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }));
  expect(screen.getByLabelText("Title")).toHaveValue("Draft");
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  dialog = await screen.findByRole("dialog", { name: "Discard unsaved changes?" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Discard changes" }));
  expect(await screen.findByRole("heading", { name: "My Notes" })).toBeInTheDocument();
});

test("guards browser back and page unload while the note is dirty", async (): Promise<void> => {
  window.history.replaceState({ idx: 0 }, "", "/notes");
  render(<App />);
  await screen.findByRole("heading", { name: "My Notes" });
  fireEvent.click(within(screen.getByRole("banner")).getByRole("button", { name: "New Note" }));
  fireEvent.change(await screen.findByLabelText("Title"), { target: { value: "Draft" } });
  const unload = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(unload);
  expect(unload.defaultPrevented).toBe(true);
  window.history.back();
  const dialog = await screen.findByRole("dialog", { name: "Discard unsaved changes?" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }));
  expect(screen.getByLabelText("Title")).toHaveValue("Draft");
  expect(window.location.pathname).toBe("/notes/new");
});

test("rejects content above the visible-character limit", async (): Promise<void> => {
  jest.mocked(noteService.getNote).mockResolvedValue({ ...note, content: `<p>${"a".repeat(50001)}</p>` });
  window.history.replaceState({}, "", "/notes/note-1");
  render(<App />);
  expect(await screen.findByText("Characters: 50,001 / 50,000", {}, { timeout: 30000 })).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole("button", { name: "Save Changes" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Note text must not exceed 50,000 characters.");
  expect(noteService.updateNote).not.toHaveBeenCalled();
}, 30000);

test("validates tags before saving, including duplicates and the ten-tag limit", async (): Promise<void> => {
  window.history.replaceState({}, "", "/notes/new");
  render(<App />);
  fireEvent.change(await screen.findByLabelText("Title"), { target: { value: "Draft" } });
  const input = screen.getByLabelText("Tags");
  fireEvent.change(input, { target: { value: "two words" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(screen.getByRole("alert")).toHaveTextContent("without spaces");
  fireEvent.change(input, { target: { value: "Alpha" } });
  fireEvent.keyDown(input, { key: "Enter" });
  fireEvent.change(input, { target: { value: "ALPHA" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(screen.getByRole("alert")).toHaveTextContent("already been added");
  for (let index = 1; index < 10; index += 1) {
    fireEvent.change(input, { target: { value: `tag${index}` } });
    fireEvent.keyDown(input, { key: "Enter" });
  }
  fireEvent.change(input, { target: { value: "eleventh" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(screen.getByRole("alert")).toHaveTextContent("at most 10 tags");
  expect(noteService.createNote).not.toHaveBeenCalled();
});

test("retains a draft after a save failure and allows a successful retry", async (): Promise<void> => {
  jest.mocked(noteService.createNote)
    .mockRejectedValueOnce(new noteService.NoteServiceError("Cannot reach the server."))
    .mockResolvedValue(note);
  window.history.replaceState({}, "", "/notes/new");
  render(<App />);
  const title = await screen.findByLabelText("Title");
  fireEvent.change(title, { target: { value: "Draft to keep" } });
  const save = screen.getByRole("button", { name: "Create Note" });
  await waitFor(() => expect(save).toBeEnabled());
  fireEvent.click(save);
  expect(await screen.findByRole("alert")).toHaveTextContent("Cannot reach the server.");
  expect(title).toHaveValue("Draft to keep");
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  const dialog = await screen.findByRole("dialog", { name: "Discard unsaved changes?" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }));
  fireEvent.click(save);
  expect(await screen.findByText("Note created")).toBeInTheDocument();
  expect(noteService.createNote).toHaveBeenCalledTimes(2);
});

test("finishes a pending save even if browser back is attempted", async (): Promise<void> => {
  let resolveSave: (value: Note) => void = (): void => { throw new Error("Save was not started."); };
  const pendingSave = new Promise<Note>((resolve) => { resolveSave = resolve; });
  jest.mocked(noteService.createNote).mockReturnValue(pendingSave);
  window.history.replaceState({ idx: 0 }, "", "/notes");
  render(<App />);
  await screen.findByRole("heading", { name: "My Notes" });
  fireEvent.click(within(screen.getByRole("banner")).getByRole("button", { name: "New Note" }));
  fireEvent.change(await screen.findByLabelText("Title"), { target: { value: "Draft" } });
  const save = screen.getByRole("button", { name: "Create Note" });
  await waitFor(() => expect(save).toBeEnabled());
  fireEvent.click(save);
  expect(screen.getByRole("button", { name: "Saving..." })).toBeDisabled();
  window.history.back();
  const dialog = await screen.findByRole("dialog", { name: "Discard unsaved changes?" });
  expect(within(dialog).getByRole("button", { name: "Discard changes" })).toBeDisabled();
  await act(async (): Promise<void> => { resolveSave(note); await pendingSave; });
  expect(await screen.findByText("Note created")).toBeInTheDocument();
  expect(window.location.pathname).toBe("/notes");
});
