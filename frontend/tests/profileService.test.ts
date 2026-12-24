import axios, { AxiosError } from "axios";
import type { AxiosAdapter, AxiosRequestConfig, AxiosResponse, InternalAxiosRequestConfig } from "axios";
import { changePassword, getProfileStats, removeAvatar, saveAvatar, updateProfile } from "../src/services/profileService";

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

const user = {
  id: "123", name: "Example", email: "example@example.com", phone: "", location: "", avatar: null,
  createdAt: "2026-01-01T00:00:00.000Z", settings: { autosave: false, defaultCategory: null }
};
const stats = { totalNotes: 2, pinnedNotes: 1, categories: 4, tags: 3, trashNotes: 1 };
const photo = "data:image/jpeg;base64,/9j/";

function response(config: InternalAxiosRequestConfig, data: unknown, status = 200): AxiosResponse {
  return { config, data, status, statusText: "", headers: {} };
}

beforeEach((): void => { mockAdapter.mockReset(); });

test("sends credentialed profile, settings, statistics, password, and avatar requests", async (): Promise<void> => {
  mockAdapter.mockImplementation(async (config) => response(config, {
    success: true,
    data: config.url === "/users/me/stats" ? stats : config.url === "/users/me/password" ? { message: "Changed" } : user
  }));
  await expect(updateProfile({ name: "Example", settings: { autosave: true, defaultCategory: null } })).resolves.toEqual(user);
  await expect(getProfileStats()).resolves.toEqual(stats);
  await expect(changePassword("current password", "new password")).resolves.toBeUndefined();
  await expect(saveAvatar(photo)).resolves.toEqual(user);
  await expect(removeAvatar()).resolves.toEqual(user);
  expect(mockAdapter.mock.calls.map(([config]) => [config.method, config.url])).toEqual([
    ["put", "/users/me"], ["get", "/users/me/stats"], ["put", "/users/me/password"],
    ["put", "/users/me/avatar"], ["delete", "/users/me/avatar"]
  ]);
  expect(JSON.parse(String(mockAdapter.mock.calls[0]?.[0].data))).toEqual({
    name: "Example", settings: { autosave: true, defaultCategory: null }
  });
  expect(JSON.parse(String(mockAdapter.mock.calls[2]?.[0].data))).toEqual({
    currentPassword: "current password", newPassword: "new password"
  });
  expect(JSON.parse(String(mockAdapter.mock.calls[3]?.[0].data))).toEqual({ dataUrl: photo });
  for (const [config] of mockAdapter.mock.calls) {
    expect(config.baseURL).toBe("/api");
    expect(config.withCredentials).toBe(true);
  }
});

test("rejects malformed or unsafe profile, statistics, and password responses", async (): Promise<void> => {
  mockAdapter.mockImplementationOnce(async (config) => response(config, {
    success: true, data: { ...user, avatar: "data:image/svg+xml;base64,PHN2Zz4=" }
  }));
  await expect(updateProfile({ name: "Example" })).rejects.toThrow("invalid response");
  mockAdapter.mockImplementationOnce(async (config) => response(config, { success: true, data: { ...stats, tags: -1 } }));
  await expect(getProfileStats()).rejects.toThrow("invalid response");
  mockAdapter.mockImplementationOnce(async (config) => response(config, { success: true, data: {} }));
  await expect(changePassword("current password", "new password")).rejects.toThrow("invalid response");
  mockAdapter.mockImplementationOnce(async (config) => response(config, { success: false, data: user }));
  await expect(saveAvatar(photo)).rejects.toThrow("invalid response");
  mockAdapter.mockImplementationOnce(async (config) => response(config, { success: true, data: { ...user, settings: {} } }));
  await expect(removeAvatar()).rejects.toThrow("invalid response");
});

test("surfaces session, network and rate-limit failures without server details", async (): Promise<void> => {
  mockAdapter.mockRejectedValueOnce(new AxiosError("Network error"));
  await expect(getProfileStats()).rejects.toThrow("Cannot reach the server");
  mockAdapter.mockImplementationOnce(async (config) => {
    throw new AxiosError("Unauthorized", "ERR_BAD_REQUEST", config, undefined, response(config, { secret: "private" }, 401));
  });
  await expect(updateProfile({ name: "Example" })).rejects.toThrow("session has expired");
  mockAdapter.mockImplementationOnce(async (config) => {
    throw new AxiosError("Rate limited", "ERR_BAD_REQUEST", config, undefined, response(config, { secret: "private" }, 429));
  });
  await expect(changePassword("current password", "new password")).rejects.toThrow("Too many attempts");
  mockAdapter.mockImplementationOnce(async (config) => {
    throw new AxiosError("Server detail", "ERR_BAD_REQUEST", config, undefined, response(config, { secret: "private" }, 500));
  });
  await expect(removeAvatar()).rejects.toThrow("Could not remove your photo");
});
