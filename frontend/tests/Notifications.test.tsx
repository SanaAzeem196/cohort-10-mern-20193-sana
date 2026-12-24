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
  listNotesPage: jest.fn(), listCategories: jest.fn(), listTags: jest.fn(),
  listTrash: jest.fn(), listNotifications: jest.fn(), restoreNote: jest.fn(), restoreAllNotes: jest.fn()
}));
jest.mock("../src/services/profileService", () => ({
  ProfileServiceError: class ProfileServiceError extends Error {},
  getProfileStats: jest.fn(), updateProfile: jest.fn(), saveAvatar: jest.fn(), removeAvatar: jest.fn(), changePassword: jest.fn()
}));

const user = {
  id: "123", name: "Example", email: "example@example.com", phone: "", location: "", avatar: null,
  createdAt: "2026-01-01T00:00:00.000Z", settings: { autosave: false, defaultCategory: null }
};
const note = {
  _id: "note-1", title: "Discarded draft", content: "", user: "123",
  createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z",
  deletedAt: "2026-01-01T00:00:00.000Z", purgeAt: "2026-01-31T00:00:00.000Z", daysRemaining: 2
};
const notification = { id: note._id, title: note.title, daysRemaining: 2 };

beforeEach((): void => {
  jest.resetAllMocks();
  window.history.replaceState({}, "", "/notes");
  jest.mocked(authService.getCurrentUser).mockResolvedValue(user);
  jest.mocked(noteService.listCategories).mockResolvedValue([]);
  jest.mocked(noteService.listTags).mockResolvedValue([]);
  jest.mocked(noteService.listNotesPage).mockResolvedValue({ notes: [], total: 0 });
  jest.mocked(noteService.listTrash).mockResolvedValue([]);
  jest.mocked(noteService.listNotifications).mockResolvedValue({ notifications: [], count: 0 });
  jest.mocked(profileService.getProfileStats).mockResolvedValue({
    totalNotes: 0, pinnedNotes: 0, categories: 0, tags: 0, trashNotes: 0
  });
});

test("shows the count and empty state, refreshes on opening, and closes with Escape or outside click", async (): Promise<void> => {
  jest.mocked(noteService.listNotifications)
    .mockResolvedValueOnce({ notifications: [notification], count: 1 })
    .mockResolvedValue({ notifications: [], count: 0 });
  render(<App />);
  const bell = await screen.findByRole("button", { name: "Notifications" });
  await waitFor(() => expect(bell).toHaveAccessibleDescription("1 notification"));
  fireEvent.click(bell);
  expect(bell).toHaveAttribute("aria-expanded", "true");
  expect(await screen.findByText("You're all caught up")).toBeInTheDocument();
  expect(bell).toHaveAccessibleDescription("0 notifications");
  fireEvent.keyDown(document, { key: "Escape" });
  expect(bell).toHaveAttribute("aria-expanded", "false");
  expect(bell).toHaveFocus();
  fireEvent.click(bell);
  expect(await screen.findByText("You're all caught up")).toBeInTheDocument();
  fireEvent.pointerDown(document.body);
  expect(bell).toHaveAttribute("aria-expanded", "false");
});

test("shows loading and safe error states, then retries", async (): Promise<void> => {
  jest.mocked(noteService.listNotifications).mockRejectedValue(new noteService.NoteServiceError("Cannot reach the server."));
  render(<App />);
  const bell = await screen.findByRole("button", { name: "Notifications" });
  await waitFor(() => expect(bell).toHaveAccessibleDescription("Notifications unavailable"));
  fireEvent.click(bell);
  const panel = screen.getByRole("region", { name: "Notifications" });
  expect(await within(panel).findByRole("alert")).toHaveTextContent("Cannot reach the server.");
  jest.mocked(noteService.listNotifications).mockResolvedValue({ notifications: [notification], count: 1 });
  fireEvent.click(within(panel).getByRole("button", { name: "Retry" }));
  expect(await within(panel).findByText("Discarded draft")).toBeInTheDocument();
  expect(within(panel).getByText("2 days left")).toBeInTheDocument();
  expect(bell).toHaveAccessibleDescription("1 notification");
});

test("ignores an older response after refreshing the open panel", async (): Promise<void> => {
  let resolveFirst: (value: noteService.Notifications) => void = (): void => { throw new Error("Request not started"); };
  const pending = new Promise<noteService.Notifications>((resolve) => { resolveFirst = resolve; });
  jest.mocked(noteService.listNotifications).mockReturnValueOnce(pending)
    .mockResolvedValue({ notifications: [], count: 0 });
  render(<App />);
  const bell = await screen.findByRole("button", { name: "Notifications" });
  fireEvent.click(bell);
  expect(await screen.findByText("You're all caught up")).toBeInTheDocument();
  await act(async (): Promise<void> => { resolveFirst({ notifications: [notification], count: 1 }); await pending; });
  expect(bell).toHaveAccessibleDescription("0 notifications");
  expect(screen.queryByText("Discarded draft")).not.toBeInTheDocument();
});

test("restores from the panel, refreshes Trash and tags, and prevents duplicate actions", async (): Promise<void> => {
  window.history.replaceState({}, "", "/notes/trash");
  let inTrash = true;
  let resolveRestore: (value: typeof note) => void = (): void => { throw new Error("Restore not started"); };
  const pending = new Promise<typeof note>((resolve) => { resolveRestore = resolve; });
  jest.mocked(noteService.listTrash).mockImplementation(() => Promise.resolve(inTrash ? [note] : []));
  jest.mocked(noteService.listNotifications).mockImplementation(() => Promise.resolve(
    inTrash ? { notifications: [notification], count: 1 } : { notifications: [], count: 0 }
  ));
  jest.mocked(noteService.restoreNote).mockReturnValue(pending);
  render(<App />);
  await screen.findByRole("heading", { name: note.title });
  fireEvent.click(screen.getByRole("button", { name: "Notifications" }));
  const panel = screen.getByRole("region", { name: "Notifications" });
  const restore = await within(panel).findByRole("button", { name: `Restore ${note.title}` });
  fireEvent.click(restore);
  expect(restore).toBeDisabled();
  fireEvent.click(restore);
  expect(noteService.restoreNote).toHaveBeenCalledTimes(1);
  inTrash = false;
  await act(async (): Promise<void> => { resolveRestore(note); await pending; });
  expect(await screen.findByText("Trash is empty")).toBeInTheDocument();
  expect(await within(panel).findByText("You're all caught up")).toBeInTheDocument();
  expect(within(panel).getByText("Note restored")).toBeInTheDocument();
  expect(panel).toHaveFocus();
  expect(screen.getByRole("button", { name: "Notifications" })).toHaveAccessibleDescription("0 notifications");
  await waitFor(() => expect(noteService.listTags).toHaveBeenCalledTimes(2));
});

test("keeps a failed restore visible and permits a retry", async (): Promise<void> => {
  let inTrash = true;
  jest.mocked(noteService.listNotifications).mockImplementation(() => Promise.resolve(
    inTrash ? { notifications: [notification], count: 1 } : { notifications: [], count: 0 }
  ));
  jest.mocked(noteService.restoreNote)
    .mockRejectedValueOnce(new noteService.NoteServiceError("Cannot reach the server."))
    .mockImplementationOnce(() => { inTrash = false; return Promise.resolve(note); });
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "Notifications" }));
  const panel = screen.getByRole("region", { name: "Notifications" });
  fireEvent.click(await within(panel).findByRole("button", { name: `Restore ${note.title}` }));
  expect(await within(panel).findByRole("alert")).toHaveTextContent("Cannot reach the server.");
  expect(within(panel).getByText(note.title)).toBeInTheDocument();
  fireEvent.click(within(panel).getByRole("button", { name: `Restore ${note.title}` }));
  expect(await within(panel).findByText("You're all caught up")).toBeInTheDocument();
  expect(noteService.restoreNote).toHaveBeenCalledTimes(2);
});

test("refreshes the current notes list after panel restoration", async (): Promise<void> => {
  let inTrash = true;
  jest.mocked(noteService.listNotifications).mockImplementation(() => Promise.resolve(
    inTrash ? { notifications: [notification], count: 1 } : { notifications: [], count: 0 }
  ));
  jest.mocked(noteService.listNotesPage).mockImplementation(() => Promise.resolve(
    inTrash ? { notes: [], total: 0 } : { notes: [note], total: 1 }
  ));
  jest.mocked(noteService.restoreNote).mockImplementation(() => { inTrash = false; return Promise.resolve(note); });
  render(<App />);
  expect(await screen.findByText("No notes yet")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Notifications" }));
  fireEvent.click(await screen.findByRole("button", { name: `Restore ${note.title}` }));
  expect(await screen.findByRole("button", { name: note.title })).toBeInTheDocument();
});

test("refreshes the notification count after a Trash bulk action", async (): Promise<void> => {
  window.history.replaceState({}, "", "/notes/trash");
  let inTrash = true;
  jest.mocked(noteService.listTrash).mockImplementation(() => Promise.resolve(inTrash ? [note] : []));
  jest.mocked(noteService.listNotifications).mockImplementation(() => Promise.resolve(
    inTrash ? { notifications: [notification], count: 1 } : { notifications: [], count: 0 }
  ));
  jest.mocked(noteService.restoreAllNotes).mockImplementation(() => { inTrash = false; return Promise.resolve(1); });
  render(<App />);
  await screen.findByRole("heading", { name: note.title });
  const bell = screen.getByRole("button", { name: "Notifications" });
  await waitFor(() => expect(bell).toHaveAccessibleDescription("1 notification"));
  fireEvent.click(screen.getByRole("button", { name: "Restore All" }));
  const dialog = screen.getByRole("dialog", { name: "Restore All Notes?" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Restore All" }));
  expect(await screen.findByText("Trash is empty")).toBeInTheDocument();
  await waitFor(() => expect(bell).toHaveAccessibleDescription("0 notifications"));
});

test("refreshes profile statistics without navigating away after panel restoration", async (): Promise<void> => {
  window.history.replaceState({}, "", "/profile");
  let inTrash = true;
  jest.mocked(noteService.listNotifications).mockImplementation(() => Promise.resolve(
    inTrash ? { notifications: [notification], count: 1 } : { notifications: [], count: 0 }
  ));
  jest.mocked(noteService.restoreNote).mockImplementation(() => { inTrash = false; return Promise.resolve(note); });
  jest.mocked(profileService.getProfileStats).mockImplementation(() => Promise.resolve({
    totalNotes: inTrash ? 0 : 1, pinnedNotes: 0, categories: 0, tags: 0, trashNotes: inTrash ? 1 : 0
  }));
  render(<App />);
  const stats = await screen.findByRole("region", { name: "Note statistics" });
  await waitFor(() => expect(within(stats).getByText("In Trash")).toHaveTextContent("1"));
  fireEvent.click(screen.getByRole("button", { name: "Notifications" }));
  fireEvent.click(await screen.findByRole("button", { name: `Restore ${note.title}` }));
  await waitFor(() => expect(within(stats).getByText("In Trash")).toHaveTextContent("0"));
  expect(within(stats).getByText("Total notes")).toHaveTextContent("1");
});
