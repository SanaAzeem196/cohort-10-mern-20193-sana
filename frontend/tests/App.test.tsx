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
  deleteNote: jest.fn()
}));

const user = { id: "123", name: "Example", email: "example@example.com" };

beforeEach((): void => {
  jest.resetAllMocks();
  window.history.replaceState({}, "", "/");
  jest.mocked(authService.getCurrentUser).mockResolvedValue(null);
  jest.mocked(noteService.listNotes).mockResolvedValue([]);
});

test("redirects anonymous users and signs them in", async (): Promise<void> => {
  jest.mocked(authService.login).mockResolvedValue(user);
  render(<App />);
  expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "example@example.com" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "example password" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  expect(await screen.findByRole("heading", { name: "Welcome, Example" })).toBeInTheDocument();
  expect(authService.login).toHaveBeenCalledWith({ email: "example@example.com", password: "example password" });
});

test("validates signup input and creates an account", async (): Promise<void> => {
  jest.mocked(authService.register).mockResolvedValue(user);
  render(<App />);
  fireEvent.click(await screen.findByRole("link", { name: "Create an account" }));
  fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Example" } });
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "example@example.com" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "short" } });
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Password must be at least 8 characters.");
  expect(authService.register).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "example password" } });
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  expect(await screen.findByRole("heading", { name: "Welcome, Example" })).toBeInTheDocument();
});

test("shows session errors and allows retry", async (): Promise<void> => {
  jest.mocked(authService.getCurrentUser)
    .mockRejectedValueOnce(new authService.AuthServiceError("Cannot reach the server."))
    .mockResolvedValueOnce(null);
  render(<App />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Cannot reach the server.");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
});

test("restores a session, redirects away from signup, and signs out", async (): Promise<void> => {
  window.history.replaceState({}, "", "/signup");
  jest.mocked(authService.getCurrentUser).mockResolvedValue(user);
  jest.mocked(authService.logout).mockResolvedValue();
  render(<App />);
  expect(await screen.findByRole("heading", { name: "Welcome, Example" })).toBeInTheDocument();
  expect(window.location.pathname).toBe("/");
  fireEvent.click(screen.getByRole("button", { name: "Profile" }));
  expect(await screen.findByRole("heading", { name: "User profile" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
  expect(authService.logout).toHaveBeenCalledTimes(1);
});

test("shows login errors without changing the authentication state", async (): Promise<void> => {
  jest.mocked(authService.login).mockRejectedValue(
    new authService.AuthServiceError("Invalid credentials or session expired.")
  );
  render(<App />);
  expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "example@example.com" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "wrong password" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Invalid credentials or session expired.");
  expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
});

test("shows logout errors and keeps the user on the profile", async (): Promise<void> => {
  jest.mocked(authService.getCurrentUser).mockResolvedValue(user);
  jest.mocked(authService.logout).mockRejectedValue(new authService.AuthServiceError("Cannot reach the server."));
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "Profile" }));
  fireEvent.click(await screen.findByRole("button", { name: "Sign out" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Cannot reach the server.");
  expect(screen.getByRole("heading", { name: "User profile" })).toBeInTheDocument();
});

test("rejects passwords exceeding the backend's UTF-8 byte limit", async (): Promise<void> => {
  render(<App />);
  expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "example@example.com" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "é".repeat(37) } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Password must not exceed 72 bytes.");
  expect(authService.login).not.toHaveBeenCalled();
});
