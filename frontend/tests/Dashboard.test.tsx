import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "../src/App";
import * as authService from "../src/services/authService";
import * as noteService from "../src/services/noteService";
import * as profileService from "../src/services/profileService";

jest.mock("../src/services/authService", () => ({
  AuthServiceError: class AuthServiceError extends Error {},
  getCurrentUser: jest.fn(), login: jest.fn(), register: jest.fn(), logout: jest.fn()
}));
jest.mock("../src/services/noteService", () => ({
  NoteServiceError: class NoteServiceError extends Error {},
  listNotifications: (): Promise<object> => Promise.resolve({ notifications: [], count: 0 }),
  listNotesPage: jest.fn(), listCategories: jest.fn(), listTags: jest.fn(),
  deleteNote: jest.fn(), setNotePinned: jest.fn(), createNote: jest.fn()
}));
jest.mock("../src/services/profileService", () => ({
  ProfileServiceError: class ProfileServiceError extends Error {},
  getProfileStats: jest.fn(), updateProfile: jest.fn(), saveAvatar: jest.fn(), removeAvatar: jest.fn(), changePassword: jest.fn()
}));

const user = { id: "123", name: "Example Person", email: "example@example.com", phone: "", location: "", avatar: null,
  createdAt: "2026-01-01T00:00:00.000Z", settings: { autosave: false, defaultCategory: null } };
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
  jest.mocked(profileService.getProfileStats).mockResolvedValue({ totalNotes: 1, pinnedNotes: 0, categories: 1, tags: 1, trashNotes: 0 });
});

test("shows backend notes safely and opens the create route", async (): Promise<void> => {
  const { container } = render(<App />);
  expect(await screen.findByRole("button", { name: "Meeting notes" })).toBeInTheDocument();
  expect(screen.getByText("Agenda")).toBeInTheDocument();
  expect(container.querySelector(".note-card script")).toBeNull();
  fireEvent.click(within(screen.getByRole("banner")).getByRole("button", { name: "New Note" }));
  expect(window.location.pathname).toBe("/notes/new");
  await waitFor(() => expect(screen.getByRole("button", { name: "Create Note" })).toBeEnabled());
});

test("requires confirmation and refreshes the list after deleting", async (): Promise<void> => {
  jest.mocked(noteService.listNotesPage).mockResolvedValueOnce({ notes: [note], total: 1 })
    .mockResolvedValue({ notes: [], total: 0 });
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "Delete Meeting notes" }));
  const dialog = screen.getByRole("dialog", { name: "Delete Note?" });
  expect(dialog).toHaveTextContent("This note will be moved to Trash. You can restore it within 30 days.");
  fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
  expect(await screen.findByText("No notes yet")).toBeInTheDocument();
  expect(noteService.deleteNote).toHaveBeenCalledWith("note-1");
});

test("keeps a note when deletion is canceled", async (): Promise<void> => {
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "Delete Meeting notes" }));
  fireEvent.click(within(screen.getByRole("dialog", { name: "Delete Note?" })).getByRole("button", { name: "Cancel" }));
  expect(screen.getByRole("button", { name: "Meeting notes" })).toBeInTheDocument();
  expect(noteService.deleteNote).not.toHaveBeenCalled();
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
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "Delete Meeting notes" }));
  fireEvent.click(within(screen.getByRole("dialog", { name: "Delete Note?" })).getByRole("button", { name: "Delete" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not delete the note.");
  expect(screen.getByRole("dialog", { name: "Delete Note?" })).toBeInTheDocument();
});

test("navigates to the user profile", async (): Promise<void> => {
  render(<App />);
  fireEvent.click(await screen.findByRole("link", { name: "Profile" }));
  const profileCard = (await screen.findByRole("heading", { name: "My Profile" })).closest("section");
  expect(profileCard).not.toBeNull();
  expect(within(profileCard as HTMLElement).getByText("Example Person")).toBeInTheDocument();
});

test("refreshes dashboard statistics after pinning a note", async (): Promise<void> => {
  jest.mocked(profileService.getProfileStats)
    .mockResolvedValueOnce({ totalNotes: 1, pinnedNotes: 0, categories: 1, tags: 1, trashNotes: 0 })
    .mockResolvedValue({ totalNotes: 1, pinnedNotes: 1, categories: 1, tags: 1, trashNotes: 0 });
  window.history.replaceState({}, "", "/dashboard");
  render(<App />);
  const stats = await screen.findByRole("region", { name: "Note statistics" });
  expect(await within(stats).findByText("Pinned")).toHaveTextContent("0 Pinned");
  fireEvent.click(await screen.findByRole("button", { name: "Pin Meeting notes" }));
  await waitFor(() => expect(within(stats).getByText("Pinned")).toHaveTextContent("1 Pinned"));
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
  await screen.findByLabelText("Category: Projects");
});

test("uses backend pagination for more than 20 notes", async (): Promise<void> => {
  jest.mocked(noteService.listNotesPage).mockResolvedValue({ notes: [note], total: 21 });
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "Next" }));
  await waitFor(() => expect(noteService.listNotesPage).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, limit: 20 })));
});

test("ignores an older search response that arrives after the latest one", async (): Promise<void> => {
  let resolveFirst: (value: noteService.NotesPage) => void = (): void => { throw new Error("Search was not started."); };
  const firstSearch = new Promise<noteService.NotesPage>((resolve) => { resolveFirst = resolve; });
  jest.mocked(noteService.listNotesPage).mockImplementation((query) => {
    if (query.q === "first") { return firstSearch; }
    if (query.q === "second") {
      return Promise.resolve({ notes: [{ ...note, title: "Latest result" }], total: 1 });
    }
    return Promise.resolve({ notes: [note], total: 1 });
  });
  render(<App />);
  await screen.findByRole("button", { name: "Meeting notes" });
  const search = screen.getByLabelText("Search notes");
  fireEvent.change(search, { target: { value: "first" } });
  await waitFor(() => expect(noteService.listNotesPage).toHaveBeenCalledWith(expect.objectContaining({ q: "first" })));
  fireEvent.change(search, { target: { value: "second" } });
  expect(await screen.findByRole("button", { name: "Latest result" })).toBeInTheDocument();
  await act(async (): Promise<void> => {
    resolveFirst({ notes: [{ ...note, title: "Stale result" }], total: 1 });
    await firstSearch;
  });
  expect(screen.getByRole("button", { name: "Latest result" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Stale result" })).not.toBeInTheDocument();
});

test("returns to the first page when a filter changes", async (): Promise<void> => {
  jest.mocked(noteService.listNotesPage).mockResolvedValue({ notes: [note], total: 21 });
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "Next" }));
  await waitFor(() => expect(noteService.listNotesPage).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })));
  fireEvent.click(await screen.findByRole("button", { name: "Projects" }));
  await waitFor(() => expect(noteService.listNotesPage).toHaveBeenLastCalledWith(
    expect.objectContaining({ category: "category-1", page: 1 })
  ));
  expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();
});

test("reports a pin failure without changing the note and permits retry", async (): Promise<void> => {
  jest.mocked(noteService.setNotePinned)
    .mockRejectedValueOnce(new noteService.NoteServiceError("Could not update the note."))
    .mockResolvedValue({ ...note, pinned: true });
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "Pin Meeting notes" }));
  expect(await within(screen.getByRole("main")).findByRole("alert")).toHaveTextContent("Could not update the note.");
  const pin = screen.getByRole("button", { name: "Pin Meeting notes" });
  expect(pin).toHaveAttribute("aria-pressed", "false");
  fireEvent.click(pin);
  await waitFor(() => expect(noteService.setNotePinned).toHaveBeenCalledTimes(2));
  expect(noteService.setNotePinned).toHaveBeenLastCalledWith("note-1", true);
});

test("searches from the profile and restores the saved list view", async (): Promise<void> => {
  window.history.replaceState({}, "", "/profile");
  window.localStorage.setItem("notes-view", "list");
  render(<App />);
  expect(await screen.findByRole("heading", { name: "My Profile" })).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole("button", { name: "List view" })).toHaveAttribute("aria-pressed", "true"));
  fireEvent.change(screen.getByLabelText("Search notes"), { target: { value: "agenda" } });
  await waitFor(() => expect(window.location.pathname).toBe("/notes"));
  await waitFor(() => expect(noteService.listNotesPage).toHaveBeenLastCalledWith(expect.objectContaining({ q: "agenda" })));
  expect(screen.getByRole("button", { name: "List view" })).toHaveAttribute("aria-pressed", "true");
});
