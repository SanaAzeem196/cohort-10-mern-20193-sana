import { fireEvent, render, screen, within } from "@testing-library/react";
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
  listNotifications: (): Promise<object> => Promise.resolve({ notifications: [], count: 0 }),
  listNotes: jest.fn(),
  listNotesPage: jest.fn(),
  listCategories: jest.fn(),
  listTags: jest.fn(),
  listTrash: jest.fn(),
  getNote: jest.fn(),
  deleteNote: jest.fn()
}));

const user = { id: "123", name: "Example", email: "example@example.com", phone: "", location: "", avatar: null,
  createdAt: "2026-01-01T00:00:00.000Z", settings: { autosave: false, defaultCategory: null } };
const note = {
  _id: "note-1", title: "Existing note", content: "<p>Existing content</p>", user: "123",
  createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z"
};

beforeEach((): void => {
  jest.resetAllMocks();
  window.history.replaceState({}, "", "/");
  jest.mocked(authService.getCurrentUser).mockResolvedValue(user);
  jest.mocked(noteService.listNotes).mockResolvedValue([]);
  jest.mocked(noteService.listNotesPage).mockResolvedValue({ notes: [], total: 0 });
  jest.mocked(noteService.listCategories).mockResolvedValue([]);
  jest.mocked(noteService.listTags).mockResolvedValue([]);
  jest.mocked(noteService.listTrash).mockResolvedValue([]);
  jest.mocked(noteService.getNote).mockResolvedValue(note);
});

test("drawer opens and closes with Escape, returning focus to its trigger", async (): Promise<void> => {
  render(<App />);
  await screen.findByRole("heading", { name: "My Notes" });
  expect(screen.getAllByRole("main")).toHaveLength(1);
  expect(screen.getAllByRole("link", { current: "page" })).toHaveLength(1);
  const trigger = screen.getByRole("button", { name: "Open navigation", hidden: true });
  trigger.focus();
  fireEvent.click(trigger);
  expect(trigger).toHaveAttribute("aria-expanded", "true");
  fireEvent.keyDown(document, { key: "Escape" });
  expect(trigger).toHaveAttribute("aria-expanded", "false");
  expect(trigger).toHaveFocus();
});

test("unauthenticated users see the auth layout without workspace navigation", async (): Promise<void> => {
  jest.mocked(authService.getCurrentUser).mockResolvedValue(null);
  render(<App />);
  expect(await screen.findByRole("heading", { name: "Your notes missed you" })).toBeInTheDocument();
  expect(screen.getByText("Memorae")).toBeInTheDocument();
  expect(screen.getAllByRole("main")).toHaveLength(1);
  expect(screen.queryByRole("complementary", { name: "Primary navigation" })).not.toBeInTheDocument();
});

test("sidebar logout errors are visible and a retry can sign out", async (): Promise<void> => {
  jest.mocked(authService.logout)
    .mockRejectedValueOnce(new authService.AuthServiceError("Cannot reach the server."))
    .mockResolvedValueOnce();
  render(<App />);
  await screen.findByRole("heading", { name: "My Notes" });
  const navigation = screen.getByRole("complementary", { name: "Primary navigation", hidden: true });
  fireEvent.click(within(navigation).getByRole("button", { name: "Log Out", hidden: true }));
  expect(await within(navigation).findByRole("alert")).toHaveTextContent("Cannot reach the server.");
  expect(screen.getByRole("heading", { name: "My Notes" })).toBeInTheDocument();
  fireEvent.click(within(navigation).getByRole("button", { name: "Log Out", hidden: true }));
  expect(await screen.findByRole("heading", { name: "Your notes missed you" })).toBeInTheDocument();
});

test("legacy note routes redirect to the editor without losing the note", async (): Promise<void> => {
  window.history.replaceState({}, "", "/notes/note-1");
  render(<App />);
  expect(await screen.findByDisplayValue("Existing note")).toBeInTheDocument();
  expect(window.location.pathname).toBe("/notes/edit/note-1");
  expect(noteService.getNote).toHaveBeenCalledWith("note-1");
  expect(screen.queryByRole("complementary", { name: "Primary navigation" })).not.toBeInTheDocument();
  expect(screen.getAllByRole("main")).toHaveLength(1);
});

test("static trash route is not treated as a note ID", async (): Promise<void> => {
  window.history.replaceState({}, "", "/notes/trash");
  render(<App />);
  expect(await screen.findByRole("heading", { name: "Trash" })).toBeInTheDocument();
  expect(await screen.findByText("Trash is empty")).toBeInTheDocument();
  expect(window.location.pathname).toBe("/notes/trash");
  expect(noteService.getNote).not.toHaveBeenCalled();
});

test("requires authentication before loading Trash", async (): Promise<void> => {
  window.history.replaceState({}, "", "/notes/trash");
  jest.mocked(authService.getCurrentUser).mockResolvedValue(null);
  render(<App />);
  expect(await screen.findByRole("heading", { name: "Your notes missed you" })).toBeInTheDocument();
  expect(noteService.listTrash).not.toHaveBeenCalled();
});
