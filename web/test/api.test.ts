import { afterEach, describe, expect, it, vi } from "vitest";
import { createTask, listTasks, listUsers, searchTasks } from "../src/api";
import type { Task, User } from "../src/types";

const task: Task = {
  id: "t9",
  title: "Write release notes",
  description: "",
  status: "todo",
  assigneeId: null,
  dueDate: null,
  createdAt: "2026-01-04T09:00:00.000Z",
  labels: [],
};

const user: User = {
  id: "u1",
  name: "Ada Lovelace",
  email: "ada@example.com",
  role: "admin",
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("api client", () => {
  it("loads tasks", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ tasks: [task] }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(listTasks()).resolves.toEqual([task]);
    const [url] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://localhost:4000/tasks");
  });

  it("creates a task", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ task }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(createTask({ title: "Write release notes" })).resolves.toEqual(
      task,
    );
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("http://localhost:4000/tasks");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      title: "Write release notes",
    });
  });

  it("loads users", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ users: [user] }),
      })),
    );
    await expect(listUsers()).resolves.toEqual([user]);
  });

  it("searches tasks", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ tasks: [task] }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(searchTasks("release notes")).resolves.toEqual([task]);
    const [url] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://localhost:4000/tasks/search?q=release%20notes");
  });

  it("encodes special characters in the search query", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ tasks: [] }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    await searchTasks("a&b=c?d");
    const [url] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(
      `http://localhost:4000/tasks/search?q=${encodeURIComponent("a&b=c?d")}`,
    );
  });
});

// Property-based tests (Track D). Generated deterministically and offline.
// COMPLEMENTS the held-out checker; does not replace it.
//
// Feature-flag wrapping: this fixture is a standalone, offline benchmark app
// with no LaunchDarkly SDK configured anywhere in the repository (see
// README.md), so per the fail-open rule these property tests exercise the
// new `listTasks({ status, sort })` query-building behavior unconditionally
// rather than being gated by
// `factory-verification-first-b-f-track-d-property-based-tests`.
describe("property: listTasks query-string building", () => {
  function gen(i: number): number {
    return (i * 2654435761) >>> 0;
  }

  const STATUSES: Array<"todo" | "in_progress" | "done" | undefined> = [
    undefined,
    "todo",
    "in_progress",
    "done",
  ];
  const SORTS: Array<"priority" | "dueDate" | undefined> = [
    undefined,
    "priority",
    "dueDate",
  ];

  async function captureUrl(
    options?: { status?: "todo" | "in_progress" | "done"; sort?: "priority" | "dueDate" },
  ): Promise<string> {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ tasks: [] }),
    }));
    vi.stubGlobal("fetch", fetchMock);
    await listTasks(options);
    const [url] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    vi.unstubAllGlobals();
    return url;
  }

  it("calling listTasks() with no arguments always hits the bare /tasks path (backward compatibility), for many repeated calls", async () => {
    let counterexample: number | null = null;
    for (let seed = 0; seed < 32; seed += 1) {
      const url = await captureUrl(undefined);
      if (url !== "http://localhost:4000/tasks") {
        counterexample = seed;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("every generated {status, sort} combination round-trips into exactly the query params that were set, for many generated inputs", async () => {
    let counterexample: number | null = null;
    for (let seed = 0; seed < 64; seed += 1) {
      const status = STATUSES[gen(seed) % STATUSES.length];
      const sort = SORTS[gen(seed + 17) % SORTS.length];
      const url = await captureUrl({ status, sort });

      const parsed = new URL(url);
      const gotStatus = parsed.searchParams.get("status");
      const gotSort = parsed.searchParams.get("sort");

      const statusOk = status === undefined ? gotStatus === null : gotStatus === status;
      const sortOk = sort === undefined ? gotSort === null : gotSort === sort;
      const pathOk = parsed.pathname === "/tasks";
      const originOk = parsed.origin === "http://localhost:4000";

      if (!statusOk || !sortOk || !pathOk || !originOk) {
        counterexample = seed;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("query string never contains extra keys beyond status/sort, for many generated inputs", async () => {
    let counterexample: number | null = null;
    for (let seed = 0; seed < 64; seed += 1) {
      const status = STATUSES[gen(seed + 3) % STATUSES.length];
      const sort = SORTS[gen(seed + 29) % SORTS.length];
      const url = await captureUrl({ status, sort });

      const parsed = new URL(url);
      const keys = [...parsed.searchParams.keys()].sort();
      const expectedKeys = [
        ...(status !== undefined ? ["status"] : []),
        ...(sort !== undefined ? ["sort"] : []),
      ].sort();

      if (JSON.stringify(keys) !== JSON.stringify(expectedKeys)) {
        counterexample = seed;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });
});
