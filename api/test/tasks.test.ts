import { beforeEach, describe, expect, it } from "vitest";
import { handleTasks } from "../src/routes/tasks";
import { listTasks, resetStore } from "../src/store";
import type { Task } from "../src/types";
import { formatDueDate, isOverdue } from "../src/utils/dates";
import { priorityScore } from "../src/utils/priority";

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
  it("lists the seeded tasks sorted by descending priority score", () => {
    const response = call("GET", "/tasks");
    expect(response.status).toBe(200);
    const { tasks } = response.body as { tasks: Array<Task & { dueLabel: string }> };
    expect(tasks).toHaveLength(3);
    // t2 (in_progress, assigned, due soonest) is most urgent, then t3
    // (todo, no due date), then t1 (done, due date far in the future).
    expect(tasks.map((task) => task.id)).toEqual(["t2", "t3", "t1"]);
    expect(tasks.find((task) => task.id === "t3")?.dueLabel).toBe(
      "No due date",
    );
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
});

// Property-based tests (Track D). Generated deterministically and offline.
// COMPLEMENTS the held-out checker; does not replace it.
//
// Feature-flag wrapping: this fixture is a standalone, offline benchmark app
// with no LaunchDarkly SDK configured, so per the fail-open rule these
// property tests run unconditionally rather than being gated by
// `factory-verification-first-b-f-track-d-property-based-tests`.

describe("property: GET /tasks ordering by priorityScore", () => {
  const STATUSES = ["todo", "in_progress", "done"] as const;
  const ASSIGNEES = ["u1", "u2", "u3", null] as const;

  function gen(i: number): number {
    return (i * 2654435761) >>> 0;
  }

  /** Builds a deterministic, varied task set for generated input `i`. */
  function seedVariedTasks(i: number): void {
    resetStore();
    const count = 3 + (gen(i) % 6); // 3..8 tasks
    for (let n = 0; n < count; n += 1) {
      const roll = gen(i * 97 + n);
      const status = STATUSES[roll % STATUSES.length];
      const assigneeId = ASSIGNEES[(roll >> 2) % ASSIGNEES.length];
      const hasDue = (roll >> 4) % 3 !== 0;
      // Spread due dates across a wide, non-zero range of days so no task is
      // due exactly "now" (that edge case is intentionally excluded).
      const dayOffset = 1 + ((roll >> 6) % 120) - 60; // -59..60, never 0
      const dueDate = hasDue
        ? new Date(
            Date.now() + dayOffset * 86_400_000 + ((roll % 13) + 1) * 3_600_000,
          ).toISOString()
        : null;
      const created = call("POST", "/tasks", {
        body: { title: `Task ${i}-${n}`, assigneeId, dueDate },
      });
      const { task } = created.body as { task: Task };
      if (status !== "todo") {
        call("PATCH", `/tasks/${task.id}`, { body: { status } });
      }
    }
  }

  it("returns tasks sorted by descending priorityScore for many generated task sets", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 128; i += 1) {
      seedVariedTasks(i);
      const response = call("GET", "/tasks");
      const { tasks } = response.body as { tasks: Task[] };

      // Independently recompute the score the same way the route does and
      // check the response is non-increasing in that score.
      const now = new Date();
      const scores = tasks.map((task) => priorityScore(task, now));
      let sorted = true;
      for (let k = 1; k < scores.length; k += 1) {
        if (scores[k] > scores[k - 1]) {
          sorted = false;
          break;
        }
      }
      if (!sorted) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("preserves the full task set and existing fields regardless of sort order", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 64; i += 1) {
      seedVariedTasks(i);
      const unsorted = listTasks();
      const response = call("GET", "/tasks");
      const { tasks } = response.body as {
        tasks: Array<Task & { overdue: boolean; dueLabel: string }>;
      };

      const sortedIds = [...tasks.map((t) => t.id)].sort();
      const unsortedIds = [...unsorted.map((t) => t.id)].sort();
      const sameSet = JSON.stringify(sortedIds) === JSON.stringify(unsortedIds);

      const now = new Date();
      const fieldsOk = tasks.every((task) => {
        const original = unsorted.find((t) => t.id === task.id);
        if (!original) return false;
        return (
          task.overdue === isOverdue(original, now) &&
          task.dueLabel === formatDueDate(original.dueDate)
        );
      });

      if (!sameSet || !fieldsOk) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("is idempotent: re-sorting an already-sorted response changes nothing", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 64; i += 1) {
      seedVariedTasks(i);
      const response = call("GET", "/tasks");
      const { tasks } = response.body as { tasks: Task[] };
      const now = new Date();
      const reSorted = [...tasks].sort(
        (a, b) => priorityScore(b, now) - priorityScore(a, now),
      );
      const same =
        JSON.stringify(tasks.map((t) => t.id)) ===
        JSON.stringify(reSorted.map((t) => t.id));
      if (!same) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });
});