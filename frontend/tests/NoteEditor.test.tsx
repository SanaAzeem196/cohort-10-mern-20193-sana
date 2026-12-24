import { fireEvent, render, screen } from "@testing-library/react";
import App from "../src/App";
import * as authService from "../src/services/authService";
import * as noteService from "../src/services/noteService";

jest.mock("../src/services/authService", () => ({
  AuthServiceError: class AuthServiceError extends Error {},
  getCurrentUser: jest.fn(),
  login: jest.fn(),
  register: jest.fn(),
  logout: jest.fn()
}));

jest.mock("../src/services/noteService", () => ({
  NoteServiceError: class NoteServiceError extends Error {},
  listNotes: jest.fn(),
  listNotesPage: jest.fn(),
  listCategories: jest.fn(),
  listTags: jest.fn(),
  getNote: jest.fn(),
  createNote: jest.fn(),
  updateNote: jest.fn(),
  deleteNote: jest.fn()
}));

const user = { id: "123", name: "Example", email: "example@example.com" };
const note = {
  _id: "note-1",
  title: "Existing note",
  content: "<p>Existing content</p>",
  user: "123",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z"
};

beforeEach((): void => {
  jest.resetAllMocks();
  window.history.replaceState({}, "", "/");
  jest.mocked(authService.getCurrentUser).mockResolvedValue(user);
  jest.mocked(noteService.listNotes).mockResolvedValue([]);
  jest.mocked(noteService.listNotesPage).mockResolvedValue({ notes: [], total: 0 });
  jest.mocked(noteService.listCategories).mockResolvedValue([]);
  jest.mocked(noteService.listTags).mockResolvedValue([]);
  jest.mocked(noteService.createNote).mockResolvedValue(note);
  jest.mocked(noteService.updateNote).mockResolvedValue(note);
  jest.mocked(noteService.getNote).mockResolvedValue(note);
});

test("creates a note and validates its title", async (): Promise<void> => {
  window.history.replaceState({}, "", "/notes/new");
  render(<App />);

  expect(await screen.findByRole("heading", { name: "Create note" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Enter a title.");
  expect(noteService.createNote).not.toHaveBeenCalled();

  fireEvent.change(screen.getByLabelText("Title"), { target: { value: "New note" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByRole("heading", { name: "My Notes" })).toBeInTheDocument();
  expect(noteService.createNote).toHaveBeenCalledWith({
    title: "New note",
    content: "<p></p>"
  });
});

test("saves the category selected when opening a new note", async (): Promise<void> => {
  window.history.replaceState({}, "", "/notes/new?category=category-1");
  render(<App />);
  fireEvent.change(await screen.findByLabelText("Title"), { target: { value: "Categorized note" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await screen.findByRole("heading", { name: "My Notes" });
  expect(noteService.createNote).toHaveBeenCalledWith({
    title: "Categorized note", content: "<p></p>", category: "category-1"
  });
});

test("loads an existing note and cancels back to the dashboard", async (): Promise<void> => {
  window.history.replaceState({}, "", "/notes/note-1");
  render(<App />);

  expect(await screen.findByDisplayValue("Existing note")).toBeInTheDocument();
  expect(noteService.getNote).toHaveBeenCalledWith("note-1");
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(await screen.findByRole("heading", { name: "My Notes" })).toBeInTheDocument();
});

test("updates an existing note and returns to the dashboard", async (): Promise<void> => {
  window.history.replaceState({}, "", "/notes/note-1");
  render(<App />);

  const title = await screen.findByDisplayValue("Existing note");
  fireEvent.change(title, { target: { value: "Updated note" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));

  expect(await screen.findByRole("heading", { name: "My Notes" })).toBeInTheDocument();
  expect(noteService.updateNote).toHaveBeenCalledWith("note-1", {
    title: "Updated note",
    content: "<p>Existing content</p>"
  });
});

test("shows an existing-note load error", async (): Promise<void> => {
  jest.mocked(noteService.getNote).mockRejectedValue(
    new noteService.NoteServiceError("Could not load the note.")
  );
  window.history.replaceState({}, "", "/notes/missing");
  render(<App />);

  expect(await screen.findByRole("alert")).toHaveTextContent("Could not load the note.");
});
