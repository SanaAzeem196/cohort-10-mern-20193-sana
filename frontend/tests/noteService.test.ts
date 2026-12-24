import axios, { AxiosError } from "axios";
import type { AxiosAdapter, AxiosRequestConfig, AxiosResponse, InternalAxiosRequestConfig } from "axios";
import {
  createCategory, emptyTrash, listCategories, listNotes, listNotesPage, listNotifications, listTags, listTrash,
  permanentlyDeleteNote, restoreAllNotes, restoreNote, setNotePinned
} from "../src/services/noteService";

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

function response(config: InternalAxiosRequestConfig, data: unknown): AxiosResponse {
  return { config, data, status: 200, statusText: "", headers: {} };
}

function note(index: number): object {
  return {
    _id: `note-${index}`, title: `Note ${index}`, content: "<p>Text</p>", user: "owner",
    createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z"
  };
}

beforeEach((): void => {
  mockAdapter.mockReset();
});

test("loads every page so the current dashboard does not hide notes", async (): Promise<void> => {
  mockAdapter.mockImplementation(async (config) => {
    const params: unknown = config.params;
    if (!params || typeof params !== "object" || !("page" in params) || typeof params.page !== "number") {
      throw new Error("Missing page parameter");
    }
    const page = params.page;
    const data = page === 1 ? Array.from({ length: 100 }, (_, index) => note(index)) : [note(100)];
    return response(config, { success: true, data, meta: { page, limit: 100, total: 101 } });
  });
  const notes = await listNotes();
  expect(notes).toHaveLength(101);
  expect(notes[100]?._id).toBe("note-100");
  expect(mockAdapter).toHaveBeenCalledTimes(2);
  expect(mockAdapter.mock.calls.map(([config]) => config.params)).toEqual([
    { page: 1, limit: 100 }, { page: 2, limit: 100 }
  ]);
});

test("supports the original unpaginated response", async (): Promise<void> => {
  mockAdapter.mockImplementation(async (config) => response(config, { success: true, data: [note(0)] }));
  expect(await listNotes()).toHaveLength(1);
});

test("reports inconsistent pages instead of silently omitting notes", async (): Promise<void> => {
  mockAdapter.mockImplementation(async (config) => response(config, {
    success: true, data: [note(0)], meta: { page: 1, limit: 100, total: 101 }
  }));
  await expect(listNotes()).rejects.toThrow("Notes changed while loading. Please try again.");
});

test("reports a missing note even when the last page is the first page", async (): Promise<void> => {
  mockAdapter.mockImplementation(async (config) => response(config, {
    success: true, data: [], meta: { page: 1, limit: 100, total: 1 }
  }));
  await expect(listNotes()).rejects.toThrow("Notes changed while loading. Please try again.");
});

test("sends note filters and parses the paginated response", async (): Promise<void> => {
  const query = { page: 2, limit: 20, q: "plan", tag: "work", pinned: true, sort: "title_asc" as const };
  mockAdapter.mockImplementation(async (config) => response(config, {
    success: true, data: [note(20)], meta: { page: 2, limit: 20, total: 21 }
  }));
  await expect(listNotesPage(query)).resolves.toMatchObject({ notes: [{ _id: "note-20" }], total: 21 });
  expect(mockAdapter.mock.calls[0]?.[0].params).toEqual(query);
});

test("rejects malformed paginated, category, and tag responses", async (): Promise<void> => {
  mockAdapter.mockImplementation(async (config) => response(config, { success: true, data: [] }));
  await expect(listNotesPage({ page: 1, limit: 20 })).rejects.toThrow("invalid response");
  mockAdapter.mockImplementation(async (config) => response(config, { success: true, data: [{}] }));
  await expect(listCategories()).rejects.toThrow("invalid response");
  await expect(listTags()).rejects.toThrow("invalid response");
});

test("sends the pin state to the pin endpoint", async (): Promise<void> => {
  mockAdapter.mockImplementation(async (config) => response(config, { success: true, data: note(1) }));
  await setNotePinned("note-1", true);
  expect(mockAdapter.mock.calls[0]?.[0].url).toBe("/notes/note-1/pin");
  expect(mockAdapter.mock.calls[0]?.[0].method).toBe("patch");
  expect(JSON.parse(String(mockAdapter.mock.calls[0]?.[0].data))).toEqual({ pinned: true });
});

test("reports a duplicate category without exposing the server error", async (): Promise<void> => {
  mockAdapter.mockImplementation(async (config) => {
    const duplicate = { ...response(config, {}), status: 409 };
    throw new AxiosError("Conflict", "ERR_BAD_REQUEST", config, undefined, duplicate);
  });
  await expect(createCategory("Plans")).rejects.toThrow("A category with this name already exists.");
  expect(mockAdapter.mock.calls[0]?.[0].url).toBe("/categories");
  expect(JSON.parse(String(mockAdapter.mock.calls[0]?.[0].data))).toEqual({ name: "Plans" });
});

test("validates Trash response dates and days remaining", async (): Promise<void> => {
  const trashed = {
    ...note(1), deletedAt: "2026-01-01T00:00:00.000Z",
    purgeAt: "2026-01-31T00:00:00.000Z", daysRemaining: 7
  };
  mockAdapter.mockImplementation(async (config) => response(config, { success: true, data: [trashed] }));
  await expect(listTrash()).resolves.toMatchObject([{ daysRemaining: 7 }]);
  expect(mockAdapter.mock.calls[0]?.[0].url).toBe("/notes/trash");
  expect(mockAdapter.mock.calls[0]?.[0].withCredentials).toBe(true);
  mockAdapter.mockImplementation(async (config) => response(config, {
    success: true, data: [{ ...trashed, deletedAt: "invalid" }]
  }));
  await expect(listTrash()).rejects.toThrow("invalid response");
});

test("uses the Trash mutation endpoints and validates their response envelopes", async (): Promise<void> => {
  mockAdapter.mockImplementation(async (config) => {
    if (config.url === "/notes/note%2F1/restore") {
      return response(config, { success: true, data: note(1) });
    }
    if (config.url === "/notes/note%2F1/permanent") {
      return response(config, { success: true, data: { message: "Deleted" } });
    }
    if (config.url === "/notes/trash/restore-all") {
      return response(config, { success: true, data: { restoredCount: 2 } });
    }
    return response(config, { success: true, data: { deletedCount: 1 } });
  });
  await restoreNote("note/1");
  await permanentlyDeleteNote("note/1");
  expect(await restoreAllNotes()).toBe(2);
  expect(await emptyTrash()).toBe(1);
  expect(mockAdapter.mock.calls.map(([config]) => [config.method, config.url])).toEqual([
    ["post", "/notes/note%2F1/restore"], ["delete", "/notes/note%2F1/permanent"],
    ["post", "/notes/trash/restore-all"], ["delete", "/notes/trash"]
  ]);
  mockAdapter.mockImplementation(async (config) => response(config, { success: true, data: { deletedCount: -1 } }));
  await expect(emptyTrash()).rejects.toThrow("invalid response");
});

test("reports missing trashed notes without treating a missing bulk endpoint as a note", async (): Promise<void> => {
  mockAdapter.mockImplementation(async (config) => {
    throw new AxiosError("Not found", "ERR_BAD_REQUEST", config, undefined, { ...response(config, {}), status: 404 });
  });
  await expect(restoreNote("missing")).rejects.toThrow("This note is no longer in Trash.");
  await expect(emptyTrash()).rejects.toThrow("Could not empty Trash.");
});

test("rejects malformed Trash responses instead of displaying invalid retention data", async (): Promise<void> => {
  const trashed = {
    ...note(1), deletedAt: "2026-01-01T00:00:00.000Z",
    purgeAt: "2026-01-31T00:00:00.000Z", daysRemaining: 7
  };
  for (const invalid of [
    { ...trashed, daysRemaining: -1 }, { ...trashed, daysRemaining: 1.5 },
    { ...trashed, purgeAt: null }, { ...trashed, purgeAt: "not-a-date" }
  ]) {
    mockAdapter.mockImplementation(async (config) => response(config, { success: true, data: [invalid] }));
    await expect(listTrash()).rejects.toThrow("invalid response");
  }
});

test("reports Trash network and session errors without exposing response details", async (): Promise<void> => {
  mockAdapter.mockImplementation(async (config) => {
    throw new AxiosError("Internal request details", "ERR_NETWORK", config);
  });
  await expect(restoreNote("note-1")).rejects.toThrow("Cannot reach the server. Please try again.");
  mockAdapter.mockImplementation(async (config) => {
    throw new AxiosError("Internal response details", "ERR_BAD_REQUEST", config, undefined, {
      ...response(config, { message: "private details" }), status: 401
    });
  });
  await expect(listTrash()).rejects.toThrow("Your session has expired. Please sign in again.");
});

test("loads and validates the notification count and item data", async (): Promise<void> => {
  const data = { notifications: [{ id: "note-1", title: "Draft", daysRemaining: 2 }], count: 1 };
  mockAdapter.mockImplementation(async (config) => response(config, { success: true, data }));
  await expect(listNotifications()).resolves.toEqual(data);
  expect(mockAdapter.mock.calls[0]?.[0].url).toBe("/notifications");
  expect(mockAdapter.mock.calls[0]?.[0].withCredentials).toBe(true);
  for (const invalid of [
    { ...data, count: 0 },
    { ...data, notifications: [{ ...data.notifications[0], daysRemaining: 4 }] },
    { notifications: [data.notifications[0], data.notifications[0]], count: 2 }
  ]) {
    mockAdapter.mockImplementation(async (config) => response(config, { success: true, data: invalid }));
    await expect(listNotifications()).rejects.toThrow("invalid response");
  }
});

test("reports notification server errors without exposing server details", async (): Promise<void> => {
  mockAdapter.mockImplementation(async (config) => {
    throw new AxiosError("Internal response details", "ERR_BAD_RESPONSE", config, undefined, {
      ...response(config, { message: "private details" }), status: 500
    });
  });
  await expect(listNotifications()).rejects.toThrow("Could not load notifications. Please try again.");
});
