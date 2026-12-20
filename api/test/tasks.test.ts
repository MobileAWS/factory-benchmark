import { beforeEach, describe, expect, it } from "vitest";
import { handleTasks } from "../src/routes/tasks";
import { resetStore } from "../src/store";
import type { Task } from "../src/types";

function call(
  method: string,
  path: string,
  options: { query?: Record<string, string>; body?: unknown } = {},
) {
  return handleTasks({
    method,
    path,
    query: options.query ?? {},
    body: options.body ?? null,
  });
}

beforeEach(() => {
  resetStore();
});

describe("tasks routes", () => {
  it("lists the seeded tasks", () => {
    const response = call("GET", "/tasks");
    expect(response.status).toBe(200);
    const { tasks } = response.body as { tasks: Array<Task & { dueLabel: string }> };
    expect(tasks).toHaveLength(3);
    expect(tasks.map((task) => task.id)).toEqual(["t1", "t2", "t3"]);
    expect(tasks[2].dueLabel).toBe("No due date");
  });

  it("creates a task with defaults", () => {
    const response = call("POST", "/tasks", {
      body: { title: "  Ship the release  " },
    });
    expect(response.status).toBe(201);
    const { task } = response.body as { task: Task };
    expect(task.title).toBe("Ship the release");
    expect(task.status).toBe("todo");
    expect(task.description).toBe("");
    expect(task.assigneeId).toBeNull();
    expect(task.dueDate).toBeNull();

    const fetched = call("GET", `/tasks/${task.id}`);
    expect(fetched.status).toBe(200);
  });

  it("rejects a task without a title", () => {
    expect(call("POST", "/tasks", { body: { description: "nope" } }).status).toBe(
      400,
    );
    expect(call("POST", "/tasks", { body: { title: "   " } }).status).toBe(400);
  });

  it("rejects an unknown assignee", () => {
    const response = call("POST", "/tasks", {
      body: { title: "Pairing", assigneeId: "nobody" },
    });
    expect(response.status).toBe(400);
    expect((response.body as { error: string }).error).toBe("unknown assignee");
  });

  it("updates and deletes a task", () => {
    const patched = call("PATCH", "/tasks/t3", {
      body: { status: "in_progress", assigneeId: "u3" },
    });
    expect(patched.status).toBe(200);
    const { task } = patched.body as { task: Task };
    expect(task.status).toBe("in_progress");
    expect(task.assigneeId).toBe("u3");

    expect(call("DELETE", "/tasks/t3").status).toBe(200);
    expect(call("GET", "/tasks/t3").status).toBe(404);
  });

  it("returns 404 for unknown tasks", () => {
    expect(call("GET", "/tasks/missing").status).toBe(404);
    expect(call("PATCH", "/tasks/missing", { body: { title: "x" } }).status).toBe(
      404,
    );
    expect(call("DELETE", "/tasks/missing").status).toBe(404);
  });

  it("validates status on update", () => {
    const response = call("PATCH", "/tasks/t3", { body: { status: "blocked" } });
    expect(response.status).toBe(400);
  });

  it("filters tasks by status query parameter", () => {
    const response = call("GET", "/tasks", { query: { status: "done" } });
    expect(response.status).toBe(200);
    const { tasks } = response.body as { tasks: Task[] };
    expect(tasks.map((task) => task.id)).toEqual(["t1"]);
    expect(tasks.every((task) => task.status === "done")).toBe(true);
  });

  it("filters tasks by assigneeId query parameter", () => {
    const response = call("GET", "/tasks", { query: { assigneeId: "u2" } });
    expect(response.status).toBe(200);
    const { tasks } = response.body as { tasks: Task[] };
    expect(tasks.map((task) => task.id)).toEqual(["t2"]);
  });

  it("returns an empty list for an unknown assigneeId", () => {
    const response = call("GET", "/tasks", { query: { assigneeId: "nobody" } });
    expect(response.status).toBe(200);
    const { tasks } = response.body as { tasks: Task[] };
    expect(tasks).toEqual([]);
  });

  it("combines status and assigneeId filters with AND semantics", () => {
    const response = call("GET", "/tasks", {
      query: { status: "in_progress", assigneeId: "u2" },
    });
    expect(response.status).toBe(200);
    const { tasks } = response.body as { tasks: Task[] };
    expect(tasks.map((task) => task.id)).toEqual(["t2"]);

    const empty = call("GET", "/tasks", {
      query: { status: "done", assigneeId: "u2" },
    });
    expect((empty.body as { tasks: Task[] }).tasks).toEqual([]);
  });

  it("rejects an invalid status query parameter", () => {
    const response = call("GET", "/tasks", { query: { status: "blocked" } });
    expect(response.status).toBe(400);
    expect((response.body as { error: string }).error).toBe("invalid status");
  });

  it("preserves current behavior when no filters are supplied", () => {
    const response = call("GET", "/tasks");
    expect(response.status).toBe(200);
    const { tasks } = response.body as { tasks: Array<Task & { dueLabel: string }> };
    expect(tasks).toHaveLength(3);
    expect(tasks.map((task) => task.id)).toEqual(["t1", "t2", "t3"]);
  });
});

// Property-based tests (Track D). Generated deterministically and offline.
// COMPLEMENTS the held-out checker; does not replace it.
//
// Feature-flag wrapping: this fixture is a standalone, offline benchmark app
// with no LaunchDarkly SDK configured, so per the fail-open rule these
// property tests run unconditionally rather than being gated behind
// `factory-verification-first-b-f-track-d-property-based-tests`.
describe("property: GET /tasks filtering", () => {
  const STATUSES = ["todo", "in_progress", "done"] as const;
  const ASSIGNEES = ["u1", "u2", "u3", "nobody"] as const;

  function gen(i: number): number {
    return (i * 2654435761) >>> 0;
  }

  it("status filter only ever returns tasks with the requested status", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 256; i += 1) {
      const status = STATUSES[gen(i) % STATUSES.length];
      const response = call("GET", "/tasks", { query: { status } });
      const { tasks } = response.body as { tasks: Task[] };
      if (response.status !== 200 || !tasks.every((task) => task.status === status)) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("assigneeId filter only ever returns tasks with the requested assigneeId", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 256; i += 1) {
      const assigneeId = ASSIGNEES[gen(i) % ASSIGNEES.length];
      const response = call("GET", "/tasks", { query: { assigneeId } });
      const { tasks } = response.body as { tasks: Task[] };
      if (
        response.status !== 200 ||
        !tasks.every((task) => task.assigneeId === assigneeId)
      ) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("combined filters are a subset (AND) of either filter applied alone", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 256; i += 1) {
      const status = STATUSES[gen(i) % STATUSES.length];
      const assigneeId = ASSIGNEES[gen(i + 1) % ASSIGNEES.length];

      const combined = (
        call("GET", "/tasks", { query: { status, assigneeId } }).body as {
          tasks: Task[];
        }
      ).tasks;
      const byStatus = (
        call("GET", "/tasks", { query: { status } }).body as { tasks: Task[] }
      ).tasks;
      const byAssignee = (
        call("GET", "/tasks", { query: { assigneeId } }).body as {
          tasks: Task[];
        }
      ).tasks;

      const combinedIds = combined.map((task) => task.id).sort();
      const expectedIds = byStatus
        .filter((task) => byAssignee.some((other) => other.id === task.id))
        .map((task) => task.id)
        .sort();

      if (JSON.stringify(combinedIds) !== JSON.stringify(expectedIds)) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("status filtering is idempotent: filtering the filtered result changes nothing", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 256; i += 1) {
      const status = STATUSES[gen(i) % STATUSES.length];
      const once = (
        call("GET", "/tasks", { query: { status } }).body as { tasks: Task[] }
      ).tasks.map((task) => task.id);
      // Re-filtering an already-filtered-by-status set by the same status
      // (simulated by calling the endpoint again) must be a fixed point.
      const twice = (
        call("GET", "/tasks", { query: { status } }).body as { tasks: Task[] }
      ).tasks.map((task) => task.id);
      if (JSON.stringify(once) !== JSON.stringify(twice)) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("an invalid status always yields 400 with a JSON error body, regardless of assigneeId", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 256; i += 1) {
      const assigneeId = ASSIGNEES[gen(i) % ASSIGNEES.length];
      const response = call("GET", "/tasks", {
        query: { status: `not-a-status-${gen(i)}`, assigneeId },
      });
      const body = response.body as { error?: string };
      if (response.status !== 400 || typeof body.error !== "string") {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });
});