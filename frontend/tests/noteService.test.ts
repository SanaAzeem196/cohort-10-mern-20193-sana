import axios, { AxiosError } from "axios";
import type { AxiosAdapter, AxiosRequestConfig, AxiosResponse, InternalAxiosRequestConfig } from "axios";
import { createCategory, listCategories, listNotes, listNotesPage, listTags, setNotePinned } from "../src/services/noteService";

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
