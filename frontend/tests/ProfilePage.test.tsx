import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "../src/App";
import * as authService from "../src/services/authService";
import * as noteService from "../src/services/noteService";
import * as profileService from "../src/services/profileService";
import * as avatarImage from "../src/utils/avatarImage";
import type { AuthUser } from "../src/types/auth";

jest.mock("../src/services/authService", () => ({
  AuthServiceError: class AuthServiceError extends Error {},
  getCurrentUser: jest.fn(), login: jest.fn(), register: jest.fn(), logout: jest.fn()
}));
jest.mock("../src/services/noteService", () => ({
  NoteServiceError: class NoteServiceError extends Error {},
  listNotifications: (): Promise<object> => Promise.resolve({ notifications: [], count: 0 }),
  listNotesPage: jest.fn(), listCategories: jest.fn(), listTags: jest.fn()
}));
jest.mock("../src/services/profileService", () => ({
  ProfileServiceError: class ProfileServiceError extends Error {},
  getProfileStats: jest.fn(), updateProfile: jest.fn(), changePassword: jest.fn(), saveAvatar: jest.fn(), removeAvatar: jest.fn()
}));
jest.mock("../src/utils/avatarImage", () => ({ AvatarImageError: class AvatarImageError extends Error {}, resizeAvatar: jest.fn() }));

const user = {
  id: "123", name: "Example Person", email: "example@example.com", phone: "", location: "", avatar: null,
  createdAt: "2026-01-01T00:00:00.000Z", settings: { autosave: false, defaultCategory: null }
};
const category = { _id: "category-1", name: "Projects", color: "#2C533E" };
const photo = "data:image/jpeg;base64,/9j/";

beforeEach((): void => {
  jest.resetAllMocks();
  window.history.replaceState({}, "", "/profile");
  jest.mocked(authService.getCurrentUser).mockResolvedValue(user);
  jest.mocked(noteService.listCategories).mockResolvedValue([category]);
  jest.mocked(noteService.listTags).mockResolvedValue([]);
  jest.mocked(profileService.getProfileStats).mockResolvedValue({ totalNotes: 2, pinnedNotes: 1, categories: 4, tags: 3, trashNotes: 1 });
});

test("saves profile and settings, synchronizes the sidebar, and keeps email read-only", async (): Promise<void> => {
  jest.mocked(profileService.updateProfile)
    .mockResolvedValueOnce({ ...user, name: "Changed Name", phone: "123" })
    .mockResolvedValueOnce({ ...user, name: "Changed Name", phone: "123", settings: { autosave: true, defaultCategory: category._id } });
  render(<App />);
  expect(await screen.findByRole("heading", { name: "My Profile" })).toBeInTheDocument();
  expect(screen.getByLabelText("Email Address")).toHaveAttribute("readonly");
  expect(await screen.findByText("Joined January 2026 · Member")).toBeInTheDocument();
  expect(await screen.findByText("Total notes")).toHaveTextContent("2");
  fireEvent.change(screen.getByLabelText("Full Name"), { target: { value: "Changed Name" } });
  fireEvent.change(screen.getByLabelText("Phone Number"), { target: { value: "123" } });
  fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
  await screen.findByText("Profile saved");
  expect(within(screen.getByLabelText("Primary navigation")).getByText("Changed Name")).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText("Autosave existing notes"));
  fireEvent.change(await screen.findByLabelText("Default category"), { target: { value: category._id } });
  fireEvent.click(screen.getByRole("button", { name: "Save settings" }));
  await screen.findByText("Settings saved");
  expect(profileService.updateProfile).toHaveBeenLastCalledWith({
    settings: { autosave: true, defaultCategory: category._id }
  });
});

test("previews, saves and removes a resized photo", async (): Promise<void> => {
  jest.mocked(avatarImage.resizeAvatar).mockResolvedValue(photo);
  jest.mocked(profileService.saveAvatar).mockResolvedValue({ ...user, avatar: photo });
  jest.mocked(profileService.removeAvatar).mockResolvedValue(user);
  render(<App />);
  const input = await screen.findByLabelText("Choose profile photo");
  fireEvent.change(input, { target: { files: [new File(["image"], "photo.jpg", { type: "image/jpeg" })] } });
  fireEvent.click(await screen.findByRole("button", { name: "Save photo" }));
  await screen.findByText("Photo saved");
  expect(profileService.saveAvatar).toHaveBeenCalledWith(photo);
  expect(within(screen.getByLabelText("Primary navigation")).getByRole("presentation", { hidden: true })).toHaveAttribute("src", photo);
  fireEvent.click(screen.getByRole("button", { name: "Remove photo" }));
  await screen.findByText("Photo removed");
  expect(profileService.removeAvatar).toHaveBeenCalledTimes(1);
});

test("checks password confirmation before making a change", async (): Promise<void> => {
  jest.mocked(profileService.changePassword).mockResolvedValue();
  render(<App />);
  fireEvent.change(await screen.findByLabelText("Current password"), { target: { value: "old password" } });
  fireEvent.change(screen.getByLabelText("New password"), { target: { value: "new password" } });
  fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "different" } });
  fireEvent.click(screen.getByRole("button", { name: "Change password" }));
  expect(screen.getByRole("alert")).toHaveTextContent("do not match");
  expect(profileService.changePassword).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "new password" } });
  fireEvent.click(screen.getByRole("button", { name: "Change password" }));
  await waitFor(() => expect(profileService.changePassword).toHaveBeenCalledWith("old password", "new password"));
  expect(await screen.findByText("Password changed")).toBeInTheDocument();
});

test("keeps failed profile edits for retry and Cancel restores the saved values", async (): Promise<void> => {
  let rejectSave: (error: Error) => void = (): void => { throw new Error("Save did not start."); };
  const pending = new Promise<typeof user>((_resolve, reject) => { rejectSave = reject; });
  jest.mocked(profileService.updateProfile).mockReturnValueOnce(pending);
  render(<App />);
  const name = await screen.findByLabelText("Full Name");
  fireEvent.change(name, { target: { value: "Unsaved name" } });
  fireEvent.change(screen.getByLabelText("Location"), { target: { value: "Unsaved location" } });
  fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
  expect(screen.getByRole("button", { name: "Saving..." })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  await act(async (): Promise<void> => { rejectSave(new profileService.ProfileServiceError("Could not save your profile.")); });
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not save your profile.");
  expect(name).toHaveValue("Unsaved name");
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(name).toHaveValue(user.name);
  expect(screen.getByLabelText("Location")).toHaveValue(user.location);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("retries statistics and category loading without substituting counts or categories", async (): Promise<void> => {
  jest.mocked(profileService.getProfileStats)
    .mockRejectedValueOnce(new profileService.ProfileServiceError("Could not load note statistics."))
    .mockResolvedValueOnce({ totalNotes: 2, pinnedNotes: 1, categories: 4, tags: 3, trashNotes: 1 });
  jest.mocked(noteService.listCategories)
    .mockRejectedValueOnce(new noteService.NoteServiceError("Could not load categories."))
    .mockResolvedValue([category]);
  render(<App />);
  const stats = await screen.findByRole("region", { name: "Note statistics" });
  expect(await within(stats).findByRole("alert")).toHaveTextContent("Could not load note statistics");
  expect(within(stats).queryByText("Total notes")).not.toBeInTheDocument();
  fireEvent.click(within(stats).getByRole("button", { name: "Retry" }));
  expect(await within(stats).findByText("Total notes")).toHaveTextContent("2");
  const settings = screen.getByRole("heading", { name: "Settings" }).closest("form");
  if (!settings) throw new Error("Settings form not found.");
  expect(await within(settings).findByRole("alert")).toHaveTextContent("Could not load categories");
  expect(within(settings).getByRole("button", { name: "Save settings" })).toBeDisabled();
  fireEvent.click(within(settings).getByRole("button", { name: "Retry categories" }));
  expect(await within(settings).findByRole("option", { name: "Projects" })).toBeInTheDocument();
  expect(within(settings).getByRole("button", { name: "Save settings" })).toBeEnabled();
});

test("preserves the saved photo when selection or upload fails and lets the user cancel the preview", async (): Promise<void> => {
  jest.mocked(authService.getCurrentUser).mockResolvedValue({ ...user, avatar: photo });
  jest.mocked(avatarImage.resizeAvatar)
    .mockRejectedValueOnce(new avatarImage.AvatarImageError("Choose a JPEG, PNG, or WebP image."))
    .mockResolvedValue("data:image/png;base64,iVBORw0KGgo=");
  jest.mocked(profileService.saveAvatar).mockRejectedValue(new profileService.ProfileServiceError("Could not save your photo."));
  render(<App />);
  const input = await screen.findByLabelText("Choose profile photo");
  fireEvent.change(input, { target: { files: [new File(["bad"], "bad.svg", { type: "image/svg+xml" })] } });
  expect(await screen.findByRole("alert")).toHaveTextContent("Choose a JPEG, PNG, or WebP image.");
  fireEvent.change(input, { target: { files: [new File(["image"], "photo.png", { type: "image/png" })] } });
  fireEvent.click(await screen.findByRole("button", { name: "Save photo" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not save your photo.");
  expect(within(screen.getByLabelText("Primary navigation")).getByRole("presentation", { hidden: true })).toHaveAttribute("src", photo);
  fireEvent.click(screen.getByRole("button", { name: "Cancel photo" }));
  expect(screen.queryByRole("button", { name: "Save photo" })).not.toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("applies saved settings to a new note without requiring a session reload", async (): Promise<void> => {
  jest.mocked(profileService.updateProfile).mockResolvedValue({
    ...user, settings: { autosave: true, defaultCategory: category._id }
  });
  render(<App />);
  fireEvent.click(await screen.findByLabelText("Autosave existing notes"));
  const selector = await screen.findByLabelText("Default category");
  await waitFor(() => expect(selector).toBeEnabled());
  fireEvent.change(selector, { target: { value: category._id } });
  fireEvent.click(screen.getByRole("button", { name: "Save settings" }));
  await screen.findByText("Settings saved");
  fireEvent.click(within(screen.getByLabelText("Primary navigation")).getByRole("button", { name: "New Note" }));
  expect(await screen.findByLabelText("Category: Projects")).toBeInTheDocument();
});

test("rejects passwords above the UTF-8 byte limit and clears password inputs after success", async (): Promise<void> => {
  jest.mocked(profileService.changePassword).mockResolvedValue();
  render(<App />);
  const current = await screen.findByLabelText("Current password");
  const next = screen.getByLabelText("New password");
  const confirm = screen.getByLabelText("Confirm new password");
  fireEvent.change(current, { target: { value: "old password" } });
  fireEvent.change(next, { target: { value: "é".repeat(37) } });
  fireEvent.change(confirm, { target: { value: "é".repeat(37) } });
  fireEvent.click(screen.getByRole("button", { name: "Change password" }));
  expect(screen.getByRole("alert")).toHaveTextContent("at most 72 bytes");
  expect(profileService.changePassword).not.toHaveBeenCalled();
  fireEvent.change(next, { target: { value: "new password" } });
  fireEvent.change(confirm, { target: { value: "new password" } });
  fireEvent.click(screen.getByRole("button", { name: "Change password" }));
  await screen.findByText("Password changed");
  expect(current).toHaveValue("");
  expect(next).toHaveValue("");
  expect(confirm).toHaveValue("");
});

test("keeps a failed password change editable without displaying a success notice", async (): Promise<void> => {
  jest.mocked(profileService.changePassword).mockRejectedValue(new profileService.ProfileServiceError("Could not change your password."));
  render(<App />);
  const current = await screen.findByLabelText("Current password");
  fireEvent.change(current, { target: { value: "old password" } });
  fireEvent.change(screen.getByLabelText("New password"), { target: { value: "new password" } });
  fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "new password" } });
  fireEvent.click(screen.getByRole("button", { name: "Change password" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not change your password.");
  expect(current).toHaveValue("old password");
  expect(screen.queryByText("Password changed")).not.toBeInTheDocument();
});

test("keeps independent profile and settings updates when responses arrive out of order", async (): Promise<void> => {
  let resolveSettings: (value: AuthUser) => void = (): void => { throw new Error("Settings update did not start."); };
  const pendingSettings = new Promise<AuthUser>((resolve) => { resolveSettings = resolve; });
  jest.mocked(profileService.updateProfile)
    .mockReturnValueOnce(pendingSettings)
    .mockResolvedValueOnce({ ...user, name: "Changed Name" });
  render(<App />);
  fireEvent.click(await screen.findByLabelText("Autosave existing notes"));
  const selector = await screen.findByLabelText("Default category");
  await waitFor(() => expect(selector).toBeEnabled());
  fireEvent.change(selector, { target: { value: category._id } });
  fireEvent.click(screen.getByRole("button", { name: "Save settings" }));
  fireEvent.change(screen.getByLabelText("Full Name"), { target: { value: "Changed Name" } });
  fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
  await screen.findByText("Profile saved");
  await act(async (): Promise<void> => {
    resolveSettings({ ...user, settings: { autosave: true, defaultCategory: category._id } });
    await pendingSettings;
  });
  expect(await screen.findByText("Settings saved")).toBeInTheDocument();
  expect(within(screen.getByLabelText("Primary navigation")).getByText("Changed Name")).toBeInTheDocument();
  fireEvent.click(within(screen.getByLabelText("Primary navigation")).getByRole("button", { name: "New Note" }));
  expect(await screen.findByLabelText("Category: Projects")).toBeInTheDocument();
});

test("redirects anonymous visitors before loading profile data", async (): Promise<void> => {
  jest.mocked(authService.getCurrentUser).mockResolvedValue(null);
  render(<App />);
  expect(await screen.findByRole("heading", { name: "Your notes missed you" })).toBeInTheDocument();
  expect(profileService.getProfileStats).not.toHaveBeenCalled();
  expect(profileService.updateProfile).not.toHaveBeenCalled();
});
