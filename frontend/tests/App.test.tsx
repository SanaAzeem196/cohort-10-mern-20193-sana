import { act, fireEvent, render, screen } from "@testing-library/react";
import App from "../src/App";
import * as authService from "../src/services/authService";
import * as noteService from "../src/services/noteService";
import * as profileService from "../src/services/profileService";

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
  deleteNote: jest.fn()
}));
jest.mock("../src/services/profileService", () => ({
  ProfileServiceError: class ProfileServiceError extends Error {},
  getProfileStats: jest.fn(), updateProfile: jest.fn(), saveAvatar: jest.fn(), removeAvatar: jest.fn(), changePassword: jest.fn()
}));

const user = { id: "123", name: "Example", email: "example@example.com", phone: "", location: "", avatar: null,
  createdAt: "2026-01-01T00:00:00.000Z", settings: { autosave: false, defaultCategory: null } };

beforeEach((): void => {
  jest.resetAllMocks();
  window.history.replaceState({}, "", "/");
  jest.mocked(authService.getCurrentUser).mockResolvedValue(null);
  jest.mocked(noteService.listNotes).mockResolvedValue([]);
  jest.mocked(noteService.listNotesPage).mockResolvedValue({ notes: [], total: 0 });
  jest.mocked(noteService.listCategories).mockResolvedValue([]);
  jest.mocked(noteService.listTags).mockResolvedValue([]);
  jest.mocked(profileService.getProfileStats).mockResolvedValue({ totalNotes: 0, pinnedNotes: 0, categories: 0, tags: 0, trashNotes: 0 });
});

test("redirects anonymous users and signs them in", async (): Promise<void> => {
  jest.mocked(authService.login).mockResolvedValue(user);
  render(<App />);
  expect(await screen.findByRole("heading", { name: "Your notes missed you" })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "example@example.com" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "example password" } });
  fireEvent.click(screen.getByRole("button", { name: "Login" }));
  expect(await screen.findByRole("heading", { name: "My Notes" })).toBeInTheDocument();
  expect(authService.login).toHaveBeenCalledWith({ email: "example@example.com", password: "example password", rememberMe: false });
});

test("sends the selected remember-me option and allows password visibility to be toggled", async (): Promise<void> => {
  jest.mocked(authService.login).mockResolvedValue(user);
  render(<App />);
  expect(await screen.findByRole("heading", { name: "Your notes missed you" })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "example@example.com" } });
  const password = screen.getByLabelText("Password");
  fireEvent.change(password, { target: { value: "example password" } });
  fireEvent.click(screen.getByRole("button", { name: "Show password" }));
  expect(password).toHaveAttribute("type", "text");
  fireEvent.click(screen.getByRole("button", { name: "Hide password" }));
  expect(password).toHaveAttribute("type", "password");
  fireEvent.click(screen.getByRole("checkbox", { name: "Remember me" }));
  fireEvent.click(screen.getByRole("button", { name: "Login" }));
  expect(await screen.findByRole("heading", { name: "My Notes" })).toBeInTheDocument();
  expect(authService.login).toHaveBeenCalledWith({
    email: "example@example.com", password: "example password", rememberMe: true
  });
});

test("validates signup input and creates an account", async (): Promise<void> => {
  jest.mocked(authService.register).mockResolvedValue(user);
  render(<App />);
  fireEvent.click(await screen.findByRole("link", { name: "Register" }));
  fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Example" } });
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "example@example.com" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "short" } });
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  expect(screen.getByText("Password must be at least 8 characters.")).toBeInTheDocument();
  expect(authService.register).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "example password" } });
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Please accept the Terms and Privacy Policy.");
  const terms = screen.getByRole("checkbox", { name: /I agree to the Terms and Privacy Policy/ });
  expect(terms).toHaveAttribute("aria-invalid", "true");
  expect(terms).toHaveAccessibleDescription("Please accept the Terms and Privacy Policy.");
  expect(authService.register).not.toHaveBeenCalled();
  fireEvent.click(terms);
  expect(terms).toHaveAttribute("aria-invalid", "false");
  expect(screen.queryByText("Please accept the Terms and Privacy Policy.")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  expect(await screen.findByRole("heading", { name: "My Notes" })).toBeInTheDocument();
  expect(authService.register).toHaveBeenCalledWith({
    name: "Example", email: "example@example.com", password: "example password", acceptTerms: true
  });
});

test("auth tabs navigate between forms and reset the previous form state", async (): Promise<void> => {
  render(<App />);
  const signIn = await screen.findByRole("link", { name: "Sign In" });
  expect(signIn).toHaveAttribute("aria-current", "page");
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "invalid" } });
  fireEvent.click(screen.getByRole("button", { name: "Login" }));
  expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("link", { name: "Sign Up" }));
  expect(screen.getByRole("heading", { name: "Start your first note" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Sign Up" })).toHaveAttribute("aria-current", "page");
  expect(window.location.pathname).toBe("/signup");
  expect(screen.getByLabelText("Email")).toHaveValue("");
  expect(screen.queryByText("Enter a valid email address.")).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("link", { name: "Sign In" }));
  expect(screen.getByRole("heading", { name: "Your notes missed you" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Sign In" })).toHaveAttribute("aria-current", "page");
  expect(window.location.pathname).toBe("/login");
});

test("login validation associates field errors and clears them as fields change", async (): Promise<void> => {
  render(<App />);
  const email = await screen.findByLabelText("Email");
  const password = screen.getByLabelText("Password");
  fireEvent.change(email, { target: { value: "invalid" } });
  fireEvent.change(password, { target: { value: "short" } });
  fireEvent.click(screen.getByRole("button", { name: "Login" }));
  expect(email).toHaveAttribute("aria-invalid", "true");
  expect(email).toHaveAccessibleDescription("Enter a valid email address.");
  expect(password).toHaveAccessibleDescription("Password must be at least 8 characters.");
  expect(authService.login).not.toHaveBeenCalled();

  fireEvent.change(email, { target: { value: "example@example.com" } });
  expect(email).toHaveAttribute("aria-invalid", "false");
  expect(screen.queryByText("Enter a valid email address.")).not.toBeInTheDocument();
  expect(password).toHaveAttribute("aria-invalid", "true");
});

test.each(["login", "register"] as const)(
  "%s shows a pending state, reports failures, and allows retry",
  async (mode): Promise<void> => {
    let rejectRequest = (_error: Error): void => { throw new Error("Request was not started."); };
    const request = mode === "login" ? jest.mocked(authService.login) : jest.mocked(authService.register);
    request.mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectRequest = reject; }));
    request.mockResolvedValueOnce(user);
    window.history.replaceState({}, "", mode === "login" ? "/login" : "/signup");
    render(<App />);
    const email = await screen.findByLabelText("Email");
    if (mode === "register") {
      fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Example" } });
      fireEvent.click(screen.getByRole("checkbox", { name: /I agree to the Terms and Privacy Policy/ }));
    }
    fireEvent.change(email, { target: { value: "example@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "example password" } });
    const buttonName = mode === "login" ? "Login" : "Create account";
    fireEvent.click(screen.getByRole("button", { name: buttonName }));
    expect(screen.getByRole("button", { name: "Please wait..." })).toBeDisabled();
    expect(request).toHaveBeenCalledTimes(1);

    await act(async (): Promise<void> => {
      rejectRequest(new authService.AuthServiceError("Cannot reach the server."));
    });
    expect(await screen.findByRole("alert")).toHaveTextContent("Cannot reach the server.");
    expect(screen.getByRole("button", { name: buttonName })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: buttonName }));
    expect(await screen.findByRole("heading", { name: "My Notes" })).toBeInTheDocument();
    expect(request).toHaveBeenCalledTimes(2);
  }
);

test("signup links expose the sample Terms and Privacy pages", async (): Promise<void> => {
  window.history.replaceState({}, "", "/signup");
  render(<App />);
  fireEvent.click(await screen.findByRole("link", { name: "Terms" }));
  expect(await screen.findByRole("heading", { name: "Terms" })).toBeInTheDocument();
  expect(screen.getByText(/Sample text for a learning project/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("link", { name: "Back to sign up" }));
  fireEvent.click(await screen.findByRole("link", { name: "Privacy Policy" }));
  expect(await screen.findByRole("heading", { name: "Privacy Policy" })).toBeInTheDocument();
  expect(screen.getByText(/Sample text for a learning project/)).toBeInTheDocument();
});

test("shows session errors and allows retry", async (): Promise<void> => {
  jest.mocked(authService.getCurrentUser)
    .mockRejectedValueOnce(new authService.AuthServiceError("Cannot reach the server."))
    .mockResolvedValueOnce(null);
  render(<App />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Cannot reach the server.");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("heading", { name: "Your notes missed you" })).toBeInTheDocument();
});

test("restores a session, redirects away from signup, and signs out", async (): Promise<void> => {
  window.history.replaceState({}, "", "/signup");
  jest.mocked(authService.getCurrentUser).mockResolvedValue(user);
  jest.mocked(authService.logout).mockResolvedValue();
  render(<App />);
  expect(await screen.findByRole("heading", { name: "My Notes" })).toBeInTheDocument();
  expect(window.location.pathname).toBe("/notes");
  fireEvent.click(screen.getByRole("link", { name: "Profile" }));
  expect(await screen.findByRole("heading", { name: "My Profile" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Log Out" }));
  expect(await screen.findByRole("heading", { name: "Your notes missed you" })).toBeInTheDocument();
  expect(authService.logout).toHaveBeenCalledTimes(1);
});

test("shows login errors without changing the authentication state", async (): Promise<void> => {
  jest.mocked(authService.login).mockRejectedValue(
    new authService.AuthServiceError("Invalid credentials or session expired.")
  );
  render(<App />);
  expect(await screen.findByRole("heading", { name: "Your notes missed you" })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "example@example.com" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "wrong password" } });
  fireEvent.click(screen.getByRole("button", { name: "Login" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Invalid credentials or session expired.");
  expect(screen.getByRole("heading", { name: "Your notes missed you" })).toBeInTheDocument();
});

test("shows logout errors and keeps the user on the profile", async (): Promise<void> => {
  jest.mocked(authService.getCurrentUser).mockResolvedValue(user);
  jest.mocked(authService.logout).mockRejectedValue(new authService.AuthServiceError("Cannot reach the server."));
  render(<App />);
  fireEvent.click(await screen.findByRole("link", { name: "Profile" }));
  fireEvent.click(await screen.findByRole("button", { name: "Log Out" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Cannot reach the server.");
  expect(screen.getByRole("heading", { name: "My Profile" })).toBeInTheDocument();
});

test("rejects passwords exceeding the backend's UTF-8 byte limit", async (): Promise<void> => {
  render(<App />);
  expect(await screen.findByRole("heading", { name: "Your notes missed you" })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "example@example.com" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "é".repeat(37) } });
  fireEvent.click(screen.getByRole("button", { name: "Login" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Password must not exceed 72 bytes.");
  expect(authService.login).not.toHaveBeenCalled();
});
