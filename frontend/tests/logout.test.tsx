import axios, { AxiosError } from "axios";
import type { AxiosAdapter, AxiosRequestConfig, AxiosResponse, InternalAxiosRequestConfig } from "axios";
import { fireEvent, render, screen } from "@testing-library/react";
import App from "../src/App";

const mockAdapter = jest.fn<ReturnType<AxiosAdapter>, Parameters<AxiosAdapter>>();

jest.mock("axios", () => {
  const actual: typeof import("axios") = jest.requireActual("axios");
  return {
    ...actual,
    __esModule: true,
    default: {
      ...actual.default,
      create: (config: AxiosRequestConfig): ReturnType<typeof axios.create> =>
        actual.default.create({ ...config, adapter: (request) => mockAdapter(request) })
    }
  };
});

function response(config: InternalAxiosRequestConfig, data: unknown, status = 200): AxiosResponse {
  return { config, data, status, statusText: "", headers: {} };
}

test("an expired session redirects to login when the user signs out", async (): Promise<void> => {
  window.history.replaceState({}, "", "/");
  mockAdapter.mockReset();
  mockAdapter.mockImplementation(async (config) => {
    if (config.url === "/auth/me") {
      return response(config, { success: true, data: { id: "123", name: "Example", email: "example@example.com",
        phone: "", location: "", avatar: null, createdAt: "2026-01-01T00:00:00.000Z",
        settings: { autosave: false, defaultCategory: null } } });
    }
    if (config.url === "/notes") {
      return response(config, { success: true, data: [], meta: { page: 1, limit: 20, total: 0 } });
    }
    if (config.url === "/categories" || config.url === "/tags") {
      return response(config, { success: true, data: [] });
    }
    if (config.url === "/notifications") {
      return response(config, { success: true, data: { notifications: [], count: 0 } });
    }
    if (config.url === "/users/me/stats") {
      return response(config, { success: true, data: { totalNotes: 0, pinnedNotes: 0, categories: 0, tags: 0, trashNotes: 0 } });
    }
    throw new AxiosError("Unauthorized", "ERR_BAD_REQUEST", config, undefined, response(config, {}, 401));
  });

  render(<App />);
  expect(await screen.findByRole("heading", { name: "My Notes" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("link", { name: "Profile" }));
  expect(await screen.findByRole("heading", { name: "My Profile" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Log Out" }));
  expect(await screen.findByRole("heading", { name: "Your notes missed you" })).toBeInTheDocument();
  expect(window.location.pathname).toBe("/login");
});
