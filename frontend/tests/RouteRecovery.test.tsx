import { fireEvent, render, screen } from "@testing-library/react";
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
  listNotifications: (): Promise<object> => Promise.resolve({ notifications: [], count: 0 })
}));
jest.mock("../src/pages/TrashPage", () => { throw new Error("Internal chunk details"); });

test("can navigate to a working page after another page fails to load", async (): Promise<void> => {
  const errorLog = jest.spyOn(console, "error").mockImplementation(() => undefined);
  try {
    window.history.replaceState({}, "", "/notes/trash");
    jest.mocked(authService.getCurrentUser).mockResolvedValue({
      id: "123", name: "Example", email: "example@example.com", phone: "", location: "", avatar: null,
      createdAt: "2026-01-01T00:00:00.000Z", settings: { autosave: false, defaultCategory: null }
    });
    jest.mocked(noteService.listCategories).mockResolvedValue([]);
    jest.mocked(noteService.listTags).mockResolvedValue([]);
    jest.mocked(noteService.listNotesPage).mockResolvedValue({ notes: [], total: 0 });
    render(<App />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load this page.");
    fireEvent.click(screen.getByRole("link", { name: "My Notes" }));
    expect(await screen.findByText("No notes yet")).toBeInTheDocument();
  } finally {
    errorLog.mockRestore();
  }
});
