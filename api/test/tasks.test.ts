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
    expect(task.labels).toEqual([]);

    const fetched = call("GET", `/tasks/${task.id}`);
    expect(fetched.status).toBe(200);
  });

  it("creates a task with a valid labels array", () => {
    const response = call("POST", "/tasks", {
      body: { title: "Ship the release", labels: ["urgent", "release"] },
    });
    expect(response.status).toBe(201);
    const { task } = response.body as { task: Task };
    expect(task.labels).toEqual(["urgent", "release"]);
  });

  it("rejects a non-array labels value on create", () => {
    const response = call("POST", "/tasks", {
      body: { title: "Ship the release", labels: "urgent" },
    });
    expect(response.status).toBe(400);
    expect((response.body as { error: string }).error).toBe(
      "labels must be an array of strings",
    );
  });

  it("rejects a labels array containing a non-string entry on create", () => {
    const response = call("POST", "/tasks", {
      body: { title: "Ship the release", labels: ["ok", 5] },
    });
    expect(response.status).toBe(400);
    expect((response.body as { error: string }).error).toBe(
      "labels must be an array of strings",
    );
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

  it("updates a task's labels with a valid array", () => {
    const response = call("PATCH", "/tasks/t3", {
      body: { labels: ["blocked", "needs-review"] },
    });
    expect(response.status).toBe(200);
    const { task } = response.body as { task: Task };
    expect(task.labels).toEqual(["blocked", "needs-review"]);

    const replaced = call("PATCH", "/tasks/t3", { body: { labels: [] } });
    expect(replaced.status).toBe(200);
    expect((replaced.body as { task: Task }).task.labels).toEqual([]);
  });

  it("rejects a non-array labels value on update", () => {
    const response = call("PATCH", "/tasks/t3", { body: { labels: "urgent" } });
    expect(response.status).toBe(400);
    expect((response.body as { error: string }).error).toBe(
      "labels must be an array of strings",
    );
  });

  it("rejects a labels array containing a non-string entry on update", () => {
    const response = call("PATCH", "/tasks/t3", {
      body: { labels: ["ok", null] },
    });
    expect(response.status).toBe(400);
    expect((response.body as { error: string }).error).toBe(
      "labels must be an array of strings",
    );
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

  it("filters tasks by status", () => {
    const response = call("GET", "/tasks", { query: { status: "done" } });
    expect(response.status).toBe(200);
    const { tasks } = response.body as { tasks: Task[] };
    expect(tasks.map((task) => task.id)).toEqual(["t1"]);
  });

  it("filters tasks by assigneeId", () => {
    const response = call("GET", "/tasks", { query: { assigneeId: "u2" } });
    expect(response.status).toBe(200);
    const { tasks } = response.body as { tasks: Task[] };
    expect(tasks.map((task) => task.id)).toEqual(["t2"]);
  });

  it("returns an empty list for an unknown assigneeId", () => {
    const response = call("GET", "/tasks", { query: { assigneeId: "nobody" } });
    expect(response.status).toBe(200);
    const { tasks } = response.body as { tasks: Task[] };
    expect(tasks).toHaveLength(0);
  });

  it("filters tasks by an empty-string assigneeId", () => {
    // req.query values are always strings (Request.query: Record<string, string>
    // in api/src/http.ts), so GET /tasks?assigneeId= arrives as assigneeId: ''.
    // That is !== undefined, so the empty string is treated as a present filter
    // value (not ignored like "no filter"). No seeded task has an empty-string
    // assigneeId, so the result is an empty list, not all tasks.
    const response = call("GET", "/tasks", { query: { assigneeId: "" } });
    expect(response.status).toBe(200);
    const { tasks } = response.body as { tasks: Task[] };
    expect(tasks).toEqual([]);
  });

  it("filters tasks by a whitespace-only assigneeId", () => {
    // A whitespace-only string is still a literal, present string value and is
    // compared with strict equality against task.assigneeId, so it does not
    // match any seeded task either.
    const response = call("GET", "/tasks", { query: { assigneeId: " " } });
    expect(response.status).toBe(200);
    const { tasks } = response.body as { tasks: Task[] };
    expect(tasks).toEqual([]);
  });

  it("combines an empty-string assigneeId with a valid status and still returns an empty result (AND semantics)", () => {
    const response = call("GET", "/tasks", {
      query: { status: "done", assigneeId: "" },
    });
    expect(response.status).toBe(200);
    const { tasks } = response.body as { tasks: Task[] };
    expect(tasks).toEqual([]);
  });

  it("applies status and assigneeId filters together (AND semantics)", () => {
    const response = call("GET", "/tasks", {
      query: { status: "in_progress", assigneeId: "u2" },
    });
    expect(response.status).toBe(200);
    const { tasks } = response.body as { tasks: Task[] };
    expect(tasks.map((task) => task.id)).toEqual(["t2"]);

    const empty = call("GET", "/tasks", {
      query: { status: "done", assigneeId: "u2" },
    });
    expect((empty.body as { tasks: Task[] }).tasks).toHaveLength(0);
  });

  it("rejects an invalid status query parameter", () => {
    const response = call("GET", "/tasks", { query: { status: "blocked" } });
    expect(response.status).toBe(400);
    expect((response.body as { error: string }).error).toBe("invalid status");
  });

  it("returns all tasks when no filters are supplied", () => {
    const response = call("GET", "/tasks");
    expect(response.status).toBe(200);
    const { tasks } = response.body as { tasks: Task[] };
    expect(tasks).toHaveLength(3);
  });

  it("includes a priorityScore on each task", () => {
    const response = call("GET", "/tasks");
    expect(response.status).toBe(200);
    const { tasks } = response.body as { tasks: Array<Task & { priorityScore: number }> };
    for (const task of tasks) {
      expect(typeof task.priorityScore).toBe("number");
    }
  });

  it("sorts tasks by priority descending", () => {
    const response = call("GET", "/tasks", { query: { sort: "priority" } });
    expect(response.status).toBe(200);
    const { tasks } = response.body as { tasks: Array<Task & { priorityScore: number }> };
    for (let i = 1; i < tasks.length; i += 1) {
      expect(tasks[i - 1].priorityScore).toBeGreaterThanOrEqual(tasks[i].priorityScore);
    }
  });

  it("sorts tasks by dueDate ascending, with no-due-date tasks last", () => {
    const response = call("GET", "/tasks", { query: { sort: "dueDate" } });
    expect(response.status).toBe(200);
    const { tasks } = response.body as { tasks: Task[] };
    const dueDates = tasks.map((task) => task.dueDate);
    const nullIndex = dueDates.indexOf(null);
    if (nullIndex !== -1) {
      expect(dueDates.slice(nullIndex).every((date) => date === null)).toBe(true);
    }
    const withDueDates = tasks.filter((task) => task.dueDate !== null);
    for (let i = 1; i < withDueDates.length; i += 1) {
      const prev = new Date(withDueDates[i - 1].dueDate as string).getTime();
      const curr = new Date(withDueDates[i].dueDate as string).getTime();
      expect(prev).toBeLessThanOrEqual(curr);
    }
  });

  it("keeps creation order when sort is omitted", () => {
    const response = call("GET", "/tasks");
    expect(response.status).toBe(200);
    const { tasks } = response.body as { tasks: Task[] };
    expect(tasks.map((task) => task.id)).toEqual(["t1", "t2", "t3"]);
  });

  it("rejects an invalid sort query parameter", () => {
    const response = call("GET", "/tasks", { query: { sort: "title" } });
    expect(response.status).toBe(400);
    expect((response.body as { error: string }).error).toBe("invalid sort");
  });
});

// Property-based tests (Track D). Generated deterministically and offline.
// COMPLEMENTS the held-out checker; does not replace it.
//
// Feature-flag wrapping: this fixture is a standalone, offline benchmark app
// with no LaunchDarkly SDK configured, so per the fail-open rule the property
// tests run unconditionally rather than being gated by
// `factory-verification-first-b-f-track-d-property-based-tests`.
describe("property: GET /tasks query filtering", () => {
  const STATUS_VALUES = ["todo", "in_progress", "done"] as const;
  const ASSIGNEE_VALUES = ["u1", "u2", "u3", null];

  function gen(i: number): number {
    return (i * 2654435761) >>> 0;
  }

  function allTaskIds(): string[] {
    return (call("GET", "/tasks").body as { tasks: Task[] }).tasks.map(
      (task) => task.id,
    );
  }

  it("status filter always returns a subset of all tasks, each matching the filter", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 256; i += 1) {
      const status = STATUS_VALUES[gen(i) % STATUS_VALUES.length];
      const response = call("GET", "/tasks", { query: { status } });
      const { tasks } = response.body as { tasks: Task[] };
      const ids = tasks.map((task) => task.id);
      const isSubset = ids.every((id) => allTaskIds().includes(id));
      const allMatch = tasks.every((task) => task.status === status);
      if (response.status !== 200 || !isSubset || !allMatch) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("assigneeId filter always returns a subset of all tasks, each matching the filter", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 256; i += 1) {
      const assignee = ASSIGNEE_VALUES[gen(i) % ASSIGNEE_VALUES.length];
      if (assignee === null) {
        continue;
      }
      const response = call("GET", "/tasks", {
        query: { assigneeId: assignee },
      });
      const { tasks } = response.body as { tasks: Task[] };
      const ids = tasks.map((task) => task.id);
      const isSubset = ids.every((id) => allTaskIds().includes(id));
      const allMatch = tasks.every((task) => task.assigneeId === assignee);
      if (response.status !== 200 || !isSubset || !allMatch) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("combining status and assigneeId filters is equivalent to intersecting each filter's results (AND semantics)", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 256; i += 1) {
      const status = STATUS_VALUES[gen(i) % STATUS_VALUES.length];
      const assignee = ASSIGNEE_VALUES[gen(i + 11) % ASSIGNEE_VALUES.length];

      const query: Record<string, string> = { status };
      if (assignee !== null) {
        query.assigneeId = assignee;
      }
      const combined = call("GET", "/tasks", { query });
      const combinedIds = new Set(
        (combined.body as { tasks: Task[] }).tasks.map((task) => task.id),
      );

      const byStatus = new Set(
        (call("GET", "/tasks", { query: { status } }).body as {
          tasks: Task[];
        }).tasks.map((task) => task.id),
      );
      const byAssignee =
        assignee === null
          ? new Set(allTaskIds())
          : new Set(
              (
                call("GET", "/tasks", {
                  query: { assigneeId: assignee },
                }).body as { tasks: Task[] }
              ).tasks.map((task) => task.id),
            );

      const expectedIds = new Set(
        [...byStatus].filter((id) => byAssignee.has(id)),
      );

      const setsEqual =
        combinedIds.size === expectedIds.size &&
        [...combinedIds].every((id) => expectedIds.has(id));

      if (combined.status !== 200 || !setsEqual) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("an invalid status value always yields a 400 'invalid status' error, regardless of assigneeId", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 256; i += 1) {
      const invalidStatus = `not-a-status-${gen(i) % 97}`;
      const assignee = ASSIGNEE_VALUES[gen(i + 5) % ASSIGNEE_VALUES.length];
      const query: Record<string, string> = { status: invalidStatus };
      if (assignee !== null) {
        query.assigneeId = assignee;
      }
      const response = call("GET", "/tasks", { query });
      const body = response.body as { error?: string };
      if (response.status !== 400 || body.error !== "invalid status") {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("filtering is idempotent: re-applying the same query twice yields the same result", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 256; i += 1) {
      const status = STATUS_VALUES[gen(i) % STATUS_VALUES.length];
      const assignee = ASSIGNEE_VALUES[gen(i + 3) % ASSIGNEE_VALUES.length];
      const query: Record<string, string> = { status };
      if (assignee !== null) {
        query.assigneeId = assignee;
      }
      const first = (call("GET", "/tasks", { query }).body as { tasks: Task[] })
        .tasks.map((task) => task.id);
      const second = (call("GET", "/tasks", { query }).body as { tasks: Task[] })
        .tasks.map((task) => task.id);
      if (JSON.stringify(first) !== JSON.stringify(second)) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("a blank (empty or whitespace-only) assigneeId is treated as a literal present filter value and never matches a seeded task", () => {
    // Generates many blank-ish strings (varying amounts of spaces, tabs, and
    // newlines, including the empty string) and asserts the invariant that,
    // since req.query values are always strings and no seeded task has a
    // blank assigneeId, every one of these requests returns 200 with an
    // empty task list -- the blank string is never silently ignored like
    // "no filter" would be.
    const BLANK_CHARS = [" ", "\t", "\n"];
    function genBlankAssignee(i: number): string {
      const length = gen(i) % 5; // 0..4 characters, 0 => ""
      let value = "";
      for (let j = 0; j < length; j += 1) {
        value += BLANK_CHARS[gen(i + j + 1) % BLANK_CHARS.length];
      }
      return value;
    }

    let counterexample: number | null = null;
    for (let i = 0; i < 256; i += 1) {
      const assigneeId = genBlankAssignee(i);
      const response = call("GET", "/tasks", { query: { assigneeId } });
      const { tasks } = response.body as { tasks: Task[] };
      if (response.status !== 200 || tasks.length !== 0) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("combining a blank assigneeId with any status always yields an empty result (AND semantics), for many generated blank strings and statuses", () => {
    const BLANK_CHARS = [" ", "\t", "\n"];
    function genBlankAssignee(i: number): string {
      const length = gen(i) % 5;
      let value = "";
      for (let j = 0; j < length; j += 1) {
        value += BLANK_CHARS[gen(i + j + 1) % BLANK_CHARS.length];
      }
      return value;
    }

    let counterexample: number | null = null;
    for (let i = 0; i < 256; i += 1) {
      const assigneeId = genBlankAssignee(i);
      const status = STATUS_VALUES[gen(i + 13) % STATUS_VALUES.length];
      const response = call("GET", "/tasks", { query: { status, assigneeId } });
      const { tasks } = response.body as { tasks: Task[] };
      if (response.status !== 200 || tasks.length !== 0) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });
});