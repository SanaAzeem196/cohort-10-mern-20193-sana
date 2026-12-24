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
  listNotes: jest.fn(),
  deleteNote: jest.fn()
}));

const user = { id: "123", name: "Example", email: "example@example.com" };
const note = {
  _id: "note-1",
  title: "Meeting notes",
  content: "<p>Agenda</p>",
  user: "123",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z"
};

beforeEach((): void => {
  jest.resetAllMocks();
  window.history.replaceState({}, "", "/");
  jest.mocked(authService.getCurrentUser).mockResolvedValue(user);
  jest.mocked(authService.logout).mockResolvedValue();
  jest.mocked(noteService.deleteNote).mockResolvedValue();
});

test("shows notes and navigates to the create route", async (): Promise<void> => {
  jest.mocked(noteService.listNotes).mockResolvedValue([note]);
  render(<App />);

  expect(await screen.findByRole("button", { name: "Meeting notes" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Create note" }));
  expect(window.location.pathname).toBe("/notes/new");
});

test("requires delete confirmation and removes a confirmed note", async (): Promise<void> => {
  jest.mocked(noteService.listNotes).mockResolvedValue([note]);
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
  render(<App />);

  fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
  expect(confirm).toHaveBeenCalledWith('Delete "Meeting notes"?');
  expect(await screen.findByText("No notes yet.")).toBeInTheDocument();
  expect(noteService.deleteNote).toHaveBeenCalledWith("note-1");
  confirm.mockRestore();
});

test("keeps a note when deletion is canceled", async (): Promise<void> => {
  jest.mocked(noteService.listNotes).mockResolvedValue([note]);
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
  render(<App />);

  fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
  expect(screen.getByRole("button", { name: "Meeting notes" })).toBeInTheDocument();
  expect(noteService.deleteNote).not.toHaveBeenCalled();
  confirm.mockRestore();
});

test("shows a load error without showing notes", async (): Promise<void> => {
  jest.mocked(noteService.listNotes).mockRejectedValue(
    new noteService.NoteServiceError("Could not load notes.")
  );
  render(<App />);

  expect(await screen.findByRole("alert")).toHaveTextContent("Could not load notes.");
  expect(screen.queryByRole("button", { name: "Meeting notes" })).not.toBeInTheDocument();
});

test("shows a delete error and keeps the note", async (): Promise<void> => {
  jest.mocked(noteService.listNotes).mockResolvedValue([note]);
  jest.mocked(noteService.deleteNote).mockRejectedValue(
    new noteService.NoteServiceError("Could not delete the note.")
  );
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
  render(<App />);

  fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not delete the note.");
  expect(screen.getByRole("button", { name: "Meeting notes" })).toBeInTheDocument();
  confirm.mockRestore();
});

test("navigates to the user profile", async (): Promise<void> => {
  jest.mocked(noteService.listNotes).mockResolvedValue([]);
  render(<App />);

  fireEvent.click(await screen.findByRole("link", { name: "Profile" }));
  const profileHeading = await screen.findByRole("heading", { name: "User profile" });
  const profileCard = profileHeading.closest("section");
  expect(profileCard).not.toBeNull();
  expect(within(profileCard as HTMLElement).getByText("Example")).toBeInTheDocument();
  expect(within(profileCard as HTMLElement).getByText("example@example.com")).toBeInTheDocument();
});
