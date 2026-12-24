import axios, { AxiosError } from "axios";
import type { AxiosAdapter, AxiosRequestConfig, AxiosResponse, InternalAxiosRequestConfig } from "axios";
import { getCurrentUser, login, logout, register } from "../src/services/authService";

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

const user = { id: "123", name: "Example", email: "example@example.com", phone: "", location: "", avatar: null,
  createdAt: "2026-01-01T00:00:00.000Z", settings: { autosave: false, defaultCategory: null } };
const credentials = { email: "example@example.com", password: "example password" };

function response(config: InternalAxiosRequestConfig, data: unknown, status = 200): AxiosResponse {
  return { config, data, status, statusText: "", headers: {} };
}

beforeEach((): void => {
  mockAdapter.mockReset();
});

test("uses credentialed API requests for signup, login, session restore, and logout", async (): Promise<void> => {
  mockAdapter.mockImplementation(async (config) =>
    response(config, { success: true, data: config.url === "/auth/logout" ? { message: "Logged out" } : user })
  );

  await expect(register({ name: "Example", ...credentials, acceptTerms: true })).resolves.toEqual(user);
  await expect(login(credentials)).resolves.toEqual(user);
  await expect(getCurrentUser()).resolves.toEqual(user);
  await expect(logout()).resolves.toBeUndefined();
  expect(mockAdapter.mock.calls.map(([config]) => [config.method, config.url])).toEqual([
    ["post", "/auth/register"], ["post", "/auth/login"], ["get", "/auth/me"], ["post", "/auth/logout"]
  ]);
  for (const [config] of mockAdapter.mock.calls) {
    expect(config.baseURL).toBe("/api");
    expect(config.withCredentials).toBe(true);
  }
});

test("treats an unauthorized session as anonymous but surfaces login errors", async (): Promise<void> => {
  mockAdapter.mockImplementation(async (config) => {
    throw new AxiosError("Unauthorized", "ERR_BAD_REQUEST", config, undefined, response(config, {}, 401));
  });
  await expect(getCurrentUser()).resolves.toBeNull();
  await expect(login(credentials)).rejects.toThrow("Invalid credentials or session expired.");
});

test("treats an unauthorized logout as an expired session, but surfaces other failures", async (): Promise<void> => {
  mockAdapter.mockImplementationOnce(async (config) => {
    throw new AxiosError("Unauthorized", "ERR_BAD_REQUEST", config, undefined, response(config, {}, 401));
  });
  await expect(logout()).resolves.toBeUndefined();
  mockAdapter.mockImplementationOnce(async (config) => {
    throw new AxiosError("Forbidden", "ERR_BAD_REQUEST", config, undefined, response(config, {}, 403));
  });
  await expect(logout()).rejects.toThrow("Something went wrong. Please try again.");
  mockAdapter.mockRejectedValueOnce(new AxiosError("Network error"));
  await expect(logout()).rejects.toThrow("Cannot reach the server. Please try again.");
});

test("surfaces duplicate account, network, and malformed response errors", async (): Promise<void> => {
  mockAdapter.mockImplementationOnce(async (config) => {
    throw new AxiosError("Conflict", "ERR_BAD_REQUEST", config, undefined, response(config, {}, 409));
  });
  await expect(register({ name: "Example", ...credentials, acceptTerms: true }))
    .rejects.toThrow("An account with this email already exists.");
  mockAdapter.mockRejectedValueOnce(new AxiosError("Network error"));
  await expect(getCurrentUser()).rejects.toThrow("Cannot reach the server. Please try again.");
  mockAdapter.mockImplementationOnce(async (config) => response(config, { success: true, data: {} }));
  await expect(login(credentials)).rejects.toThrow("The server returned an invalid response.");
});
