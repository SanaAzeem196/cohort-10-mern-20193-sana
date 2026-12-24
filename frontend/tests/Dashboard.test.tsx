import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
  deleteNote: jest.fn(), setNotePinned: jest.fn(), createNote: jest.fn()
}));

const user = { id: "123", name: "Example Person", email: "example@example.com" };
const category = { _id: "category-1", name: "Projects", color: "#2C533E" };
const note = {
  _id: "note-1", title: "Meeting notes", content: "<p>Agenda</p><script>bad()</script>",
  user: "123", category: "category-1", tags: ["planning"], pinned: false,
  createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z"
};

beforeEach((): void => {
  jest.resetAllMocks();
  window.localStorage.clear();
  window.history.replaceState({}, "", "/");
  jest.mocked(authService.getCurrentUser).mockResolvedValue(user);
  jest.mocked(authService.logout).mockResolvedValue();
  jest.mocked(noteService.listCategories).mockResolvedValue([category]);
  jest.mocked(noteService.listTags).mockResolvedValue([{ tag: "planning", count: 1 }]);
  jest.mocked(noteService.listNotesPage).mockResolvedValue({ notes: [note], total: 1 });
  jest.mocked(noteService.deleteNote).mockResolvedValue();
  jest.mocked(noteService.setNotePinned).mockResolvedValue({ ...note, pinned: true });
});

test("shows backend notes safely and opens the create route", async (): Promise<void> => {
  const { container } = render(<App />);
  expect(await screen.findByRole("button", { name: "Meeting notes" })).toBeInTheDocument();
  expect(screen.getByText("Agenda")).toBeInTheDocument();
  expect(container.querySelector(".note-card script")).toBeNull();
  fireEvent.click(within(screen.getByRole("banner")).getByRole("button", { name: "New Note" }));
  expect(window.location.pathname).toBe("/notes/new");
});

test("requires confirmation and refreshes the list after deleting", async (): Promise<void> => {
  jest.mocked(noteService.listNotesPage).mockResolvedValueOnce({ notes: [note], total: 1 })
    .mockResolvedValue({ notes: [], total: 0 });
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "Delete Meeting notes" }));
  expect(confirm).toHaveBeenCalledWith('Delete "Meeting notes"? This action cannot be undone.');
  expect(await screen.findByText("No notes yet")).toBeInTheDocument();
  expect(noteService.deleteNote).toHaveBeenCalledWith("note-1");
  confirm.mockRestore();
});

test("keeps a note when deletion is canceled", async (): Promise<void> => {
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "Delete Meeting notes" }));
  expect(screen.getByRole("button", { name: "Meeting notes" })).toBeInTheDocument();
  expect(noteService.deleteNote).not.toHaveBeenCalled();
  confirm.mockRestore();
});

test("shows a load error and allows retry", async (): Promise<void> => {
  jest.mocked(noteService.listNotesPage).mockRejectedValueOnce(new noteService.NoteServiceError("Could not load notes."))
    .mockResolvedValue({ notes: [note], total: 1 });
  render(<App />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not load notes.");
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(await screen.findByRole("button", { name: "Meeting notes" })).toBeInTheDocument();
});

test("shows a delete error and keeps the note", async (): Promise<void> => {
  jest.mocked(noteService.deleteNote).mockRejectedValue(new noteService.NoteServiceError("Could not delete the note."));
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "Delete Meeting notes" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not delete the note.");
  expect(screen.getByRole("button", { name: "Meeting notes" })).toBeInTheDocument();
  confirm.mockRestore();
});

test("navigates to the user profile", async (): Promise<void> => {
  render(<App />);
  fireEvent.click(await screen.findByRole("link", { name: "Profile" }));
  const profileCard = (await screen.findByRole("heading", { name: "User profile" })).closest("section");
  expect(profileCard).not.toBeNull();
  expect(within(profileCard as HTMLElement).getByText("Example Person")).toBeInTheDocument();
});

test("filters, sorts, pins, and persists the view preference", async (): Promise<void> => {
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "Projects" }));
  await waitFor(() => expect(noteService.listNotesPage).toHaveBeenLastCalledWith(expect.objectContaining({ category: "category-1" })));
  fireEvent.click(screen.getByRole("button", { name: "#planning" }));
  await waitFor(() => expect(noteService.listNotesPage).toHaveBeenLastCalledWith(expect.objectContaining({ tag: "planning" })));
  fireEvent.change(screen.getByLabelText("Sort notes"), { target: { value: "title_asc" } });
  await waitFor(() => expect(noteService.listNotesPage).toHaveBeenLastCalledWith(expect.objectContaining({ sort: "title_asc" })));
  fireEvent.click(screen.getByRole("button", { name: "List view" }));
  expect(window.localStorage.getItem("notes-view")).toBe("list");
  fireEvent.click(screen.getByRole("button", { name: "Pin Meeting notes" }));
  await waitFor(() => expect(noteService.setNotePinned).toHaveBeenCalledWith("note-1", true));
});

test("debounces search and pinned navigation queries the backend", async (): Promise<void> => {
  render(<App />);
  await screen.findByRole("button", { name: "Meeting notes" });
  fireEvent.change(screen.getByLabelText("Search notes"), { target: { value: "agenda" } });
  await waitFor(() => expect(noteService.listNotesPage).toHaveBeenLastCalledWith(expect.objectContaining({ q: "agenda" })));
  fireEvent.click(screen.getByRole("link", { name: "Pinned Notes" }));
  await waitFor(() => expect(noteService.listNotesPage).toHaveBeenLastCalledWith(expect.objectContaining({ pinned: true })));
  expect(screen.getByRole("link", { name: "Pinned Notes" })).toHaveAttribute("aria-current", "page");
  expect(screen.getByRole("link", { name: "My Notes" })).not.toHaveAttribute("aria-current", "page");
});

test("shows the pinned empty state and clears the filter", async (): Promise<void> => {
  window.history.replaceState({}, "", "/notes?pinned=true");
  jest.mocked(noteService.listNotesPage).mockResolvedValue({ notes: [], total: 0 });
  render(<App />);
  expect(await screen.findByText("No pinned notes yet")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
  await waitFor(() => expect(window.location.search).toBe(""));
});

test("reports category loading failures and permits retry", async (): Promise<void> => {
  jest.mocked(noteService.listCategories)
    .mockRejectedValueOnce(new noteService.NoteServiceError("Cannot reach the server."))
    .mockResolvedValue([category]);
  render(<App />);
  await screen.findByRole("heading", { name: "My Notes" });
  expect(await within(screen.getByRole("main")).findByRole("alert")).toHaveTextContent("Could not load categories.");
  fireEvent.click(screen.getByRole("button", { name: "Retry categories" }));
  expect(await screen.findByRole("button", { name: "Projects" })).toBeInTheDocument();
});

test("Dashboard requests the six most recently updated notes", async (): Promise<void> => {
  window.history.replaceState({}, "", "/dashboard");
  render(<App />);
  expect(await screen.findByRole("heading", { name: "Welcome, Example" })).toBeInTheDocument();
  await waitFor(() => expect(noteService.listNotesPage).toHaveBeenCalledWith({ page: 1, limit: 6, sort: "updated_desc" }));
});

test("opens a new note with the selected backend category", async (): Promise<void> => {
  render(<App />);
  await screen.findByRole("button", { name: "Meeting notes" });
  fireEvent.click(screen.getByLabelText("Choose note category"));
  fireEvent.click(await screen.findByRole("button", { name: "New note in Projects" }));
  expect(window.location.pathname).toBe("/notes/new");
  expect(window.location.search).toBe("?category=category-1");
});

test("uses backend pagination for more than 20 notes", async (): Promise<void> => {
  jest.mocked(noteService.listNotesPage).mockResolvedValue({ notes: [note], total: 21 });
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "Next" }));
  await waitFor(() => expect(noteService.listNotesPage).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, limit: 20 })));
});
