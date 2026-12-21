import { afterEach, describe, expect, it, vi } from "vitest";
import { createTask, listTasks, listUsers } from "../src/api";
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
});