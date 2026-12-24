import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "../src/App";
import * as authService from "../src/services/authService";
import * as noteService from "../src/services/noteService";

jest.mock("../src/services/authService", () => ({
  AuthServiceError: class AuthServiceError extends Error {},
  getCurrentUser: jest.fn(), login: jest.fn(), register: jest.fn(), logout: jest.fn()
}));
jest.mock("../src/services/noteService", () => ({
  NoteServiceError: class NoteServiceError extends Error {},
  listNotifications: (): Promise<object> => Promise.resolve({ notifications: [], count: 0 }),
  listNotesPage: jest.fn(), listCategories: jest.fn(), listTags: jest.fn(), deleteNote: jest.fn(),
  listTrash: jest.fn(), restoreNote: jest.fn(), permanentlyDeleteNote: jest.fn(),
  restoreAllNotes: jest.fn(), emptyTrash: jest.fn()
}));

const user = { id: "123", name: "Example", email: "example@example.com", phone: "", location: "", avatar: null,
  createdAt: "2026-01-01T00:00:00.000Z", settings: { autosave: false, defaultCategory: null } };
const note = {
  _id: "note-1", title: "Discarded draft", content: "<p>Body</p><script>bad()</script>", user: "123",
  createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z",
  deletedAt: new Date(Date.now() - 3 * 86_400_000).toISOString(),
  purgeAt: new Date(Date.now() + 2 * 86_400_000).toISOString(), daysRemaining: 2
};

beforeEach((): void => {
  jest.resetAllMocks();
  window.history.replaceState({}, "", "/notes/trash");
  jest.mocked(authService.getCurrentUser).mockResolvedValue(user);
  jest.mocked(noteService.listCategories).mockResolvedValue([]);
  jest.mocked(noteService.listTags).mockResolvedValue([]);
  jest.mocked(noteService.listTrash).mockResolvedValue([note]);
  jest.mocked(noteService.restoreNote).mockResolvedValue(note);
  jest.mocked(noteService.permanentlyDeleteNote).mockResolvedValue();
  jest.mocked(noteService.restoreAllNotes).mockResolvedValue(1);
  jest.mocked(noteService.emptyTrash).mockResolvedValue(1);
});

test("shows sanitized Trash notes and restores a note through the API", async (): Promise<void> => {
  jest.mocked(noteService.listTrash).mockResolvedValueOnce([note]).mockResolvedValue([]);
  const { container } = render(<App />);
  expect(await screen.findByRole("heading", { name: "Discarded draft" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Empty Trash" })).toBeEnabled();
  expect(screen.getByRole("button", { name: "Restore All" })).toBeEnabled();
  expect(screen.getByText("Deleted 3 days ago")).toBeInTheDocument();
  expect(screen.getByText("2 days left")).toBeInTheDocument();
  expect(container.querySelector(".trash-note script")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Restore Discarded draft" }));
  expect(await screen.findByText("Trash is empty")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Empty Trash" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Restore All" })).toBeDisabled();
  expect(noteService.restoreNote).toHaveBeenCalledWith("note-1");
  expect(screen.getByText("Note restored")).toBeInTheDocument();
});

test("requires confirmation for permanent deletion and keeps errors in the dialog", async (): Promise<void> => {
  jest.mocked(noteService.permanentlyDeleteNote)
    .mockRejectedValueOnce(new noteService.NoteServiceError("Cannot reach the server."))
    .mockResolvedValue();
  jest.mocked(noteService.listTrash).mockResolvedValueOnce([note]).mockResolvedValue([]);
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "Delete Discarded draft permanently" }));
  const dialog = screen.getByRole("dialog", { name: "Delete Note?" });
  expect(dialog).toHaveTextContent("This action cannot be undone.");
  fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
  expect(await within(dialog).findByRole("alert")).toHaveTextContent("Cannot reach the server.");
  fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
  expect(await screen.findByText("Trash is empty")).toBeInTheDocument();
  expect(noteService.permanentlyDeleteNote).toHaveBeenCalledTimes(2);
});

test.each([
  { button: "Restore All", title: "Restore All Notes?", action: "restoreAllNotes" as const },
  { button: "Empty Trash", title: "Empty Trash?", action: "emptyTrash" as const }
])("$button requires confirmation before calling the backend", async ({ button, title, action }): Promise<void> => {
  jest.mocked(noteService.listTrash).mockResolvedValueOnce([note]).mockResolvedValue([]);
  render(<App />);
  await screen.findByRole("heading", { name: "Discarded draft" });
  fireEvent.click(screen.getByRole("button", { name: button }));
  const dialog = screen.getByRole("dialog", { name: title });
  expect(noteService[action]).not.toHaveBeenCalled();
  fireEvent.click(within(dialog).getByRole("button", { name: button }));
  expect(await screen.findByText("Trash is empty")).toBeInTheDocument();
  expect(noteService[action]).toHaveBeenCalledTimes(1);
});

test("shows loading and failure states, disables bulk actions, and retries", async (): Promise<void> => {
  let rejectLoad: (reason?: unknown) => void = (): void => { throw new Error("Load was not started."); };
  const pending = new Promise<noteService.TrashNote[]>((_resolve, reject) => { rejectLoad = reject; });
  jest.mocked(noteService.listTrash).mockReturnValueOnce(pending).mockResolvedValue([note]);
  render(<App />);
  expect(await screen.findByRole("status", { name: "Loading Trash" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Empty Trash" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Restore All" })).toBeDisabled();
  await act(async (): Promise<void> => { rejectLoad(new noteService.NoteServiceError("Cannot reach the server.")); });
  expect(await screen.findByRole("alert")).toHaveTextContent("Cannot reach the server.");
  expect(screen.queryByText("Trash is empty")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Empty Trash" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(await screen.findByRole("heading", { name: "Discarded draft" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Restore All" })).toBeEnabled();
});

test("traps confirmation focus and Escape cancels without deleting", async (): Promise<void> => {
  render(<App />);
  const trigger = await screen.findByRole("button", { name: "Delete Discarded draft permanently" });
  trigger.focus();
  fireEvent.click(trigger);
  const dialog = screen.getByRole("dialog", { name: "Delete Note?" });
  const close = within(dialog).getByRole("button", { name: "Close" });
  const confirm = within(dialog).getByRole("button", { name: "Delete" });
  expect(close).toHaveFocus();
  fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
  expect(confirm).toHaveFocus();
  fireEvent.keyDown(document, { key: "Tab" });
  expect(close).toHaveFocus();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
  expect(noteService.permanentlyDeleteNote).not.toHaveBeenCalled();
});

test("keeps a pending destructive action open and prevents duplicate requests", async (): Promise<void> => {
  let resolveDelete: () => void = (): void => { throw new Error("Deletion was not started."); };
  const pending = new Promise<void>((resolve) => { resolveDelete = resolve; });
  jest.mocked(noteService.permanentlyDeleteNote).mockReturnValue(pending);
  jest.mocked(noteService.listTrash).mockResolvedValueOnce([note]).mockResolvedValue([]);
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "Delete Discarded draft permanently" }));
  const dialog = screen.getByRole("dialog", { name: "Delete Note?" });
  const confirm = within(dialog).getByRole("button", { name: "Delete" });
  confirm.focus();
  fireEvent.click(confirm);
  expect(within(dialog).getByRole("button", { name: "Please wait..." })).toBeDisabled();
  fireEvent.click(within(dialog).getByRole("button", { name: "Please wait..." }));
  expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeDisabled();
  expect(within(dialog).getByRole("button", { name: "Close" })).toBeDisabled();
  expect(dialog).toHaveFocus();
  fireEvent.keyDown(document, { key: "Tab" });
  expect(dialog).toHaveFocus();
  fireEvent.keyDown(document, { key: "Escape" });
  if (!dialog.parentElement) { throw new Error("Missing dialog backdrop."); }
  fireEvent.mouseDown(dialog.parentElement);
  expect(screen.getByRole("dialog", { name: "Delete Note?" })).toBeInTheDocument();
  expect(noteService.permanentlyDeleteNote).toHaveBeenCalledTimes(1);
  await act(async (): Promise<void> => { resolveDelete(); await pending; });
  expect(await screen.findByText("Trash is empty")).toBeInTheDocument();
});

test("retains a note after restore failure and refreshes tags after retry", async (): Promise<void> => {
  jest.mocked(noteService.restoreNote)
    .mockRejectedValueOnce(new noteService.NoteServiceError("Cannot reach the server."))
    .mockResolvedValue(note);
  jest.mocked(noteService.listTrash).mockResolvedValueOnce([note]).mockResolvedValue([]);
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "Restore Discarded draft" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Cannot reach the server.");
  expect(screen.getByRole("heading", { name: "Discarded draft" })).toBeInTheDocument();
  expect(screen.queryByText("Note restored")).not.toBeInTheDocument();
  expect(noteService.listTags).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Restore Discarded draft" }));
  expect(await screen.findByText("Trash is empty")).toBeInTheDocument();
  await waitFor(() => expect(noteService.listTags).toHaveBeenCalledTimes(2));
  expect(noteService.restoreNote).toHaveBeenCalledTimes(2);
});

test.each([
  { button: "Restore All", title: "Restore All Notes?", action: "restoreAllNotes" as const },
  { button: "Empty Trash", title: "Empty Trash?", action: "emptyTrash" as const }
])("$button can be canceled and keeps the notes when the request fails", async ({ button, title, action }): Promise<void> => {
  jest.mocked(noteService[action]).mockRejectedValueOnce(new noteService.NoteServiceError("Cannot reach the server."));
  render(<App />);
  await screen.findByRole("heading", { name: "Discarded draft" });
  fireEvent.click(screen.getByRole("button", { name: button }));
  fireEvent.click(within(screen.getByRole("dialog", { name: title })).getByRole("button", { name: "Cancel" }));
  expect(noteService[action]).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: button }));
  const dialog = screen.getByRole("dialog", { name: title });
  fireEvent.click(within(dialog).getByRole("button", { name: button }));
  expect(await within(dialog).findByRole("alert")).toHaveTextContent("Cannot reach the server.");
  fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(screen.getByRole("heading", { name: "Discarded draft" })).toBeInTheDocument();
  expect(screen.queryByText("Trash is empty")).not.toBeInTheDocument();
});

test("shows days left only at seven days or less, including expired notes", async (): Promise<void> => {
  const notes = [8, 7, 1, 0].map((daysRemaining) => ({
    ...note, _id: `note-${daysRemaining}`, title: `Deadline ${daysRemaining}`, daysRemaining
  }));
  jest.mocked(noteService.listTrash).mockResolvedValue(notes);
  render(<App />);
  await screen.findByRole("heading", { name: "Deadline 8" });
  const card = (title: string): HTMLElement => {
    const article = screen.getByRole("heading", { name: title }).closest("article");
    if (!article) { throw new Error("Trash card not found."); }
    return article;
  };
  expect(within(card("Deadline 8")).queryByText(/days? left/)).not.toBeInTheDocument();
  expect(within(card("Deadline 7")).getByText("7 days left")).toBeInTheDocument();
  expect(within(card("Deadline 1")).getByText("1 day left")).toBeInTheDocument();
  expect(within(card("Deadline 0")).getByText("0 days left")).toBeInTheDocument();
});

test("moves a note to Trash and restores it back to the notes list", async (): Promise<void> => {
  let inTrash = false;
  window.history.replaceState({}, "", "/notes");
  jest.mocked(noteService.listNotesPage).mockImplementation(async () => ({
    notes: inTrash ? [] : [note], total: inTrash ? 0 : 1
  }));
  jest.mocked(noteService.listTrash).mockImplementation(async () => inTrash ? [note] : []);
  jest.mocked(noteService.deleteNote).mockImplementation(async () => { inTrash = true; });
  jest.mocked(noteService.restoreNote).mockImplementation(async () => { inTrash = false; return note; });
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "Delete Discarded draft" }));
  const dialog = screen.getByRole("dialog", { name: "Delete Note?" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
  expect(await screen.findByText("No notes yet")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("link", { name: "Trash" }));
  fireEvent.click(await screen.findByRole("button", { name: "Restore Discarded draft" }));
  expect(await screen.findByText("Trash is empty")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("link", { name: "My Notes" }));
  expect(await screen.findByRole("button", { name: "Discarded draft" })).toBeInTheDocument();
  expect(noteService.deleteNote).toHaveBeenCalledWith("note-1");
  expect(noteService.restoreNote).toHaveBeenCalledWith("note-1");
});
