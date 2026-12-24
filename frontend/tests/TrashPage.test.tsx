import { fireEvent, render, screen, within } from "@testing-library/react";
import App from "../src/App";
import * as authService from "../src/services/authService";
import * as noteService from "../src/services/noteService";

jest.mock("../src/services/authService", () => ({
  AuthServiceError: class AuthServiceError extends Error {},
  getCurrentUser: jest.fn(), login: jest.fn(), register: jest.fn(), logout: jest.fn()
}));
jest.mock("../src/services/noteService", () => ({
  NoteServiceError: class NoteServiceError extends Error {},
  listNotesPage: jest.fn(), listCategories: jest.fn(), listTags: jest.fn(),
  listTrash: jest.fn(), restoreNote: jest.fn(), permanentlyDeleteNote: jest.fn(),
  restoreAllNotes: jest.fn(), emptyTrash: jest.fn()
}));

const user = { id: "123", name: "Example", email: "example@example.com" };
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
  expect(screen.getByText("Deleted 3 days ago")).toBeInTheDocument();
  expect(screen.getByText("2 days left")).toBeInTheDocument();
  expect(container.querySelector(".trash-note script")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Restore Discarded draft" }));
  expect(await screen.findByText("Trash is empty")).toBeInTheDocument();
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
