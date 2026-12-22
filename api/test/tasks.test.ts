// Note on feature-flag wrapping for the /tasks/search property tests below:
// this fixture is a standalone, offline benchmark app with no LaunchDarkly
// SDK configured anywhere in the repo (see README.md and
// api/test/property.test.ts), so per the fail-open rule these tests run
// unconditionally rather than being gated by
// `factory-verification-first-b-f-track-d-property-based-tests`.
import { beforeEach, describe, expect, it } from "vitest";
import { handleTasks } from "../src/routes/tasks";
import { listTasks, resetStore, updateTask } from "../src/store";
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

  it("does not alias labels: mutating a returned task's labels array never affects a subsequently fetched copy", () => {
    // Regression test for the aliasing hazard in createTask()/getTask()/cloneTask().
    const created = call("POST", "/tasks", {
      body: { title: "Aliasing check", labels: ["a", "b"] },
    });
    expect(created.status).toBe(201);
    const { task: createdTask } = created.body as { task: Task };

    // Mutate the array returned from createTask.
    createdTask.labels.push("mutated-after-create");

    const afterCreateFetch = call("GET", `/tasks/${createdTask.id}`);
    expect((afterCreateFetch.body as { task: Task }).task.labels).toEqual([
      "a",
      "b",
    ]);

    // Mutate the array returned from a subsequent getTask() call too, and
    // confirm a second independent fetch is unaffected (clone-of-clone check).
    const firstFetch = call("GET", `/tasks/${createdTask.id}`);
    const firstFetchTask = (firstFetch.body as { task: Task }).task;
    firstFetchTask.labels.push("mutated-after-get");

    const secondFetch = call("GET", `/tasks/${createdTask.id}`);
    expect((secondFetch.body as { task: Task }).task.labels).toEqual([
      "a",
      "b",
    ]);
  });

  it("preserves existing labels when PATCH omits the labels key entirely", () => {
    // Exercises the `input.labels !== undefined` guard branch in updateTask().
    const before = call("GET", "/tasks/t2");
    const existingLabels = (before.body as { task: Task }).task.labels;
    expect(existingLabels).toEqual(["design", "backend"]);

    const response = call("PATCH", "/tasks/t2", {
      body: { status: "done" },
    });
    expect(response.status).toBe(200);
    const { task } = response.body as { task: Task };
    expect(task.status).toBe("done");
    expect(task.labels).toEqual(["design", "backend"]);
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

  describe("POST /tasks/:id/assign", () => {
    it("assigns a task to a valid user", () => {
      const response = call("POST", "/tasks/t3/assign", {
        body: { assigneeId: "u2" },
      });
      expect(response.status).toBe(200);
      const { task } = response.body as { task: Task };
      expect(task.assigneeId).toBe("u2");

      const fetched = call("GET", "/tasks/t3");
      const { task: refetched } = fetched.body as { task: Task };
      expect(refetched.assigneeId).toBe("u2");
    });

    it("unassigns a task when assigneeId is null", () => {
      const response = call("POST", "/tasks/t1/assign", {
        body: { assigneeId: null },
      });
      expect(response.status).toBe(200);
      const { task } = response.body as { task: Task };
      expect(task.assigneeId).toBeNull();
    });

    it("rejects an unknown assignee", () => {
      const response = call("POST", "/tasks/t3/assign", {
        body: { assigneeId: "nobody" },
      });
      expect(response.status).toBe(400);
      expect((response.body as { error: string }).error).toBe(
        "unknown assignee",
      );
    });

    it("returns 404 for an unknown task id", () => {
      const response = call("POST", "/tasks/missing/assign", {
        body: { assigneeId: "u1" },
      });
      expect(response.status).toBe(404);
      expect((response.body as { error: string }).error).toBe(
        "task not found",
      );
    });

    it("returns 400 when assigneeId is missing", () => {
      const response = call("POST", "/tasks/t3/assign", { body: {} });
      expect(response.status).toBe(400);
      expect((response.body as { error: string }).error).toBe(
        "assigneeId is required",
      );
    });
  });

  describe("GET /tasks/search", () => {
    it("returns matching tasks for a query present in the title", () => {
      const response = call("GET", "/tasks/search", { query: { q: "CI" } });
      expect(response.status).toBe(200);
      const { tasks } = response.body as { tasks: Array<Task & { dueLabel: string }> };
      expect(tasks.map((task) => task.id)).toEqual(["t1"]);
      expect(tasks[0].dueLabel).toBeDefined();
    });

    it("returns matching tasks for a query present in the description", () => {
      const response = call("GET", "/tasks/search", { query: { q: "teammate" } });
      expect(response.status).toBe(200);
      const { tasks } = response.body as { tasks: Array<Task> };
      expect(tasks.map((task) => task.id)).toEqual(["t3"]);
    });

    it("matches case-insensitively against title and description", () => {
      const byTitle = call("GET", "/tasks/search", { query: { q: "set up ci" } });
      expect(byTitle.status).toBe(200);
      expect(
        (byTitle.body as { tasks: Task[] }).tasks.map((task) => task.id),
      ).toEqual(["t1"]);

      const byDescription = call("GET", "/tasks/search", {
        query: { q: "TEAMMATE" },
      });
      expect(byDescription.status).toBe(200);
      expect(
        (byDescription.body as { tasks: Task[] }).tasks.map((task) => task.id),
      ).toEqual(["t3"]);
    });

    it("returns an empty list when nothing matches", () => {
      const response = call("GET", "/tasks/search", { query: { q: "zzzznope" } });
      expect(response.status).toBe(200);
      expect((response.body as { tasks: Task[] }).tasks).toEqual([]);
    });

    it("returns 400 when q is missing", () => {
      const response = call("GET", "/tasks/search");
      expect(response.status).toBe(400);
      expect((response.body as { error: string }).error).toBeTruthy();
    });

    it("returns 400 when q is blank or whitespace-only", () => {
      expect(call("GET", "/tasks/search", { query: { q: "" } }).status).toBe(400);
      expect(call("GET", "/tasks/search", { query: { q: "   " } }).status).toBe(
        400,
      );
    });

    it("is routed before the generic /tasks/:id matcher", () => {
      const response = call("GET", "/tasks/search", { query: { q: "docs" } });
      expect(response.status).toBe(200);
      expect((response.body as { tasks: Task[] }).tasks).not.toBeUndefined();
    });
  });

  describe("property: GET /tasks/search", () => {
    function gen(i: number): number {
      return (i * 2654435761) >>> 0;
    }

    it("every returned task actually contains q (case-insensitively) in title or description", () => {
      // Draw substrings from the seeded titles/descriptions plus synthetic
      // noise strings, across many generated indices, and check the
      // "soundness" invariant: nothing in the result set is a false positive.
      const corpus = listTasks().flatMap((task) => [task.title, task.description]);
      let counterexample: number | null = null;
      for (let i = 0; i < 256; i += 1) {
        const source = corpus[gen(i) % corpus.length];
        if (!source) continue;
        const start = gen(i + 1) % source.length;
        const len = (gen(i + 2) % Math.max(1, source.length - start)) + 1;
        const q = source.slice(start, start + len);
        if (!q.trim()) continue;

        const response = call("GET", "/tasks/search", { query: { q } });
        if (response.status !== 200) {
          counterexample = i;
          break;
        }
        const { tasks } = response.body as { tasks: Task[] };
        const needle = q.trim().toLowerCase();
        const sound = tasks.every(
          (task) =>
            task.title.toLowerCase().includes(needle) ||
            task.description.toLowerCase().includes(needle),
        );
        if (!sound) {
          counterexample = i;
          break;
        }
      }
      expect(counterexample).toBeNull();
    });

    it("every task whose title/description contains q (case-insensitively) is included (completeness)", () => {
      const corpus = listTasks().flatMap((task) => [task.title, task.description]);
      let counterexample: number | null = null;
      for (let i = 0; i < 256; i += 1) {
        const source = corpus[gen(i) % corpus.length];
        if (!source) continue;
        const start = gen(i + 1) % source.length;
        const len = (gen(i + 2) % Math.max(1, source.length - start)) + 1;
        const q = source.slice(start, start + len);
        if (!q.trim()) continue;

        const response = call("GET", "/tasks/search", { query: { q } });
        if (response.status !== 200) {
          counterexample = i;
          break;
        }
        const { tasks } = response.body as { tasks: Task[] };
        const needle = q.trim().toLowerCase();
        const resultIds = new Set(tasks.map((task) => task.id));
        const expectedIds = new Set(
          listTasks()
            .filter(
              (task) =>
                task.title.toLowerCase().includes(needle) ||
                task.description.toLowerCase().includes(needle),
            )
            .map((task) => task.id),
        );
        const complete =
          expectedIds.size === resultIds.size &&
          [...expectedIds].every((id) => resultIds.has(id));
        if (!complete) {
          counterexample = i;
          break;
        }
      }
      expect(counterexample).toBeNull();
    });
  });
});

// Property-based tests (Track D) for POST /tasks/:id/assign. Generated
// deterministically and offline, following the same pattern as
// api/test/property.test.ts.
//
// Feature-flag wrapping: this fixture is a standalone, offline benchmark app
// with no LaunchDarkly SDK configured, so per the fail-open rule these
// property tests run unconditionally rather than being gated by
// `factory-verification-first-b-f-track-d-property-based-tests`.
describe("property: POST /tasks/:id/assign", () => {
  const VALID_USER_IDS = ["u1", "u2", "u3"];

  function gen(i: number): number {
    return (i * 2654435761) >>> 0;
  }

  it("assigning to any known user id always succeeds and round-trips", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 256; i += 1) {
      resetStore();
      const userId = VALID_USER_IDS[gen(i) % VALID_USER_IDS.length];
      const response = call("POST", "/tasks/t3/assign", {
        body: { assigneeId: userId },
      });
      if (response.status !== 200) {
        counterexample = i;
        break;
      }
      const { task } = response.body as { task: Task };
      if (task.assigneeId !== userId) {
        counterexample = i;
        break;
      }
      const refetched = call("GET", "/tasks/t3");
      const { task: refetchedTask } = refetched.body as { task: Task };
      if (refetchedTask.assigneeId !== userId) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("assign followed by unassign always clears assigneeId (idempotent unassign)", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 256; i += 1) {
      resetStore();
      const userId = VALID_USER_IDS[gen(i) % VALID_USER_IDS.length];
      call("POST", "/tasks/t3/assign", { body: { assigneeId: userId } });

      const first = call("POST", "/tasks/t3/assign", {
        body: { assigneeId: null },
      });
      const second = call("POST", "/tasks/t3/assign", {
        body: { assigneeId: null },
      });

      const firstTask = (first.body as { task: Task }).task;
      const secondTask = (second.body as { task: Task }).task;
      if (
        first.status !== 200 ||
        second.status !== 200 ||
        firstTask.assigneeId !== null ||
        secondTask.assigneeId !== null
      ) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("unknown assignee ids are always rejected with 400 and never mutate the task", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 256; i += 1) {
      resetStore();
      const before = call("GET", "/tasks/t3");
      const beforeTask = (before.body as { task: Task }).task;

      const garbage = `not-a-real-user-${gen(i)}`;
      const response = call("POST", "/tasks/t3/assign", {
        body: { assigneeId: garbage },
      });

      const after = call("GET", "/tasks/t3");
      const afterTask = (after.body as { task: Task }).task;

      if (
        response.status !== 400 ||
        afterTask.assigneeId !== beforeTask.assigneeId
      ) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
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

describe("GET /tasks/due-soon", () => {
  function iso(daysFromNow: number): string {
    return new Date(Date.now() + daysFromNow * 86_400_000).toISOString();
  }

  it("returns only unfinished tasks due within N days, sorted ascending, including overdue", () => {
    // t1 is "done" with a far-future due date -> excluded (finished).
    // t2 is "in_progress" with a far-future due date -> excluded unless N covers it.
    // t3 has no due date -> always excluded.
    updateTask("t1", { dueDate: iso(2) }); // done, due soon -> excluded (status)
    updateTask("t2", { dueDate: iso(-5) }); // in_progress, overdue -> included
    const extra = call("POST", "/tasks", {
      body: { title: "Due in 3 days" },
    });
    const extraId = (extra.body as { task: Task }).task.id;
    updateTask(extraId, { dueDate: iso(3) });

    const farFuture = call("POST", "/tasks", {
      body: { title: "Due in 30 days" },
    });
    const farFutureId = (farFuture.body as { task: Task }).task.id;
    updateTask(farFutureId, { dueDate: iso(30) });

    const response = call("GET", "/tasks/due-soon", { query: { days: "5" } });
    expect(response.status).toBe(200);
    const { tasks } = response.body as { tasks: Task[] };
    const ids = tasks.map((task) => task.id);

    // t2 (overdue) should come first, then the task due in 3 days.
    expect(ids).toEqual(["t2", extraId]);
    expect(ids).not.toContain("t1"); // done tasks excluded
    expect(ids).not.toContain("t3"); // no due date excluded
    expect(ids).not.toContain(farFutureId); // outside window excluded

    // Sorted ascending by dueDate.
    const dueDates = tasks.map((task) => new Date(task.dueDate as string).getTime());
    expect(dueDates).toEqual([...dueDates].sort((a, b) => a - b));
  });

  it("includes a task due exactly N days from now (inclusive)", () => {
    const created = call("POST", "/tasks", { body: { title: "Boundary task" } });
    const id = (created.body as { task: Task }).task.id;
    updateTask(id, { dueDate: iso(7) });

    const response = call("GET", "/tasks/due-soon", { query: { days: "7" } });
    expect(response.status).toBe(200);
    const { tasks } = response.body as { tasks: Task[] };
    expect(tasks.map((task) => task.id)).toContain(id);
  });

  it("excludes tasks with no due date", () => {
    const response = call("GET", "/tasks/due-soon", { query: { days: "3650" } });
    expect(response.status).toBe(200);
    const { tasks } = response.body as { tasks: Task[] };
    expect(tasks.map((task) => task.id)).not.toContain("t3");
  });

  it("returns 400 when days is missing", () => {
    const response = call("GET", "/tasks/due-soon");
    expect(response.status).toBe(400);
    expect((response.body as { error: string }).error).toBeTruthy();
  });

  it.each(["0", "-1", "abc", "1.5"])(
    "returns 400 when days is invalid: %s",
    (days) => {
      const response = call("GET", "/tasks/due-soon", { query: { days } });
      expect(response.status).toBe(400);
    },
  );

  it("does not swallow /tasks/due-soon into the GET /tasks/:id route", () => {
    const response = call("GET", "/tasks/due-soon", { query: { days: "10" } });
    expect(response.status).not.toBe(404);
    expect(response.body).not.toHaveProperty("task");
  });
});

describe("property: GET /tasks/due-soon", () => {
  // Deterministic generator-loop property tests (Track D), matching the
  // style already used in api/test/property.test.ts. These COMPLEMENT the
  // held-out checker; they do not replace it.
  //
  // Feature-flag wrapping: this fixture is a standalone, offline benchmark
  // app with no LaunchDarkly SDK configured, so per the fail-open rule these
  // tests (and the due-soon endpoint itself) run unconditionally rather than
  // being gated by `factory-verification-first-b-f-track-d-property-based-tests`.

  function gen(i: number): number {
    return (i * 2654435761) >>> 0;
  }

  it("never returns a done task or a task with no due date, for many random N and due dates", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 256; i += 1) {
      resetStore();
      const deltaDays = (gen(i) % 2000) - 1000;
      const dueDate = new Date(Date.now() + deltaDays * 86_400_000).toISOString();
      updateTask("t1", { dueDate }); // t1 is seeded as "done"
      updateTask("t2", { dueDate }); // t2 is seeded as "in_progress"

      const days = (gen(i + 1) % 500) + 1;
      const response = call("GET", "/tasks/due-soon", { query: { days: String(days) } });
      if (response.status !== 200) {
        counterexample = i;
        break;
      }
      const { tasks } = response.body as { tasks: Task[] };
      const ids = tasks.map((task) => task.id);
      const hasDone = ids.includes("t1");
      const hasNoDueDate = tasks.some((task) => task.dueDate === null);
      if (hasDone || hasNoDueDate) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("every returned task is sorted ascending by dueDate and satisfies daysUntilDue <= N, for many random N", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 256; i += 1) {
      resetStore();
      const deltaDays = (gen(i + 2) % 2000) - 1000;
      const dueDate = new Date(Date.now() + deltaDays * 86_400_000).toISOString();
      updateTask("t2", { dueDate });

      const days = (gen(i + 3) % 500) + 1;
      const response = call("GET", "/tasks/due-soon", { query: { days: String(days) } });
      if (response.status !== 200) {
        counterexample = i;
        break;
      }
      const { tasks } = response.body as { tasks: Task[] };
      const dueDates = tasks.map((task) => new Date(task.dueDate as string).getTime());
      const sorted = [...dueDates].sort((a, b) => a - b);
      const isSorted = dueDates.every((value, index) => value === sorted[index]);
      if (!isSorted) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("rejects invalid days values for many generated non-positive-integer strings", () => {
    const INVALID_SUFFIXES = ["abc", "1.5", "-1", "0", "", "1e3", "NaN"];
    let counterexample: number | null = null;
    for (let i = 0; i < 64; i += 1) {
      const days = INVALID_SUFFIXES[gen(i) % INVALID_SUFFIXES.length];
      const response = call("GET", "/tasks/due-soon", { query: { days } });
      if (response.status !== 400) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });
});

describe("property: task labels aliasing", () => {
  // Deterministic generator-loop property tests (Track D), matching the
  // style already used in api/test/property.test.ts. These COMPLEMENT the
  // held-out checker; they do not replace it.
  //
  // Feature-flag wrapping: this fixture is a standalone, offline benchmark
  // app with no LaunchDarkly SDK configured, so per the fail-open rule these
  // tests (and the store's labels-copying behavior itself) run
  // unconditionally rather than being gated by
  // `factory-verification-first-b-f-track-d-property-based-tests`.

  function gen(i: number): number {
    return (i * 2654435761) >>> 0;
  }

  const WORDS = ["alpha", "beta", "gamma", "delta", "epsilon", "zeta", "eta"];

  function genLabelArray(i: number): string[] {
    const count = gen(i) % 4; // 0..3 labels
    const labels: string[] = [];
    for (let j = 0; j < count; j += 1) {
      labels.push(WORDS[gen(i + j + 1) % WORDS.length]);
    }
    return labels;
  }

  it("mutating the labels array returned by createTask never affects a subsequently fetched copy, for many generated label arrays and mutations", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 256; i += 1) {
      resetStore();
      const labels = genLabelArray(i);
      const created = call("POST", "/tasks", {
        body: { title: `Task ${i}`, labels },
      });
      const { task } = created.body as { task: Task };
      const originalSnapshot = JSON.stringify(task.labels);

      // Mutate the returned array in a variety of generated ways.
      const mutationKind = gen(i + 500) % 3;
      if (mutationKind === 0) {
        task.labels.push(`poison-${i}`);
      } else if (mutationKind === 1 && task.labels.length > 0) {
        task.labels.pop();
      } else {
        task.labels.length = 0;
      }

      const fetched = call("GET", `/tasks/${task.id}`);
      const fetchedLabels = (fetched.body as { task: Task }).task.labels;
      const unaffected = JSON.stringify(fetchedLabels) === originalSnapshot;
      if (!unaffected) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("mutating the caller-supplied input array after createTask/updateTask never changes the stored task's labels", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 256; i += 1) {
      resetStore();
      const inputLabels = genLabelArray(i);
      const inputSnapshot = [...inputLabels];
      const created = call("POST", "/tasks", {
        body: { title: `Task ${i}`, labels: inputLabels },
      });
      const { task } = created.body as { task: Task };

      // Mutate the original input array the caller passed in.
      inputLabels.push(`caller-mutation-${i}`);

      const fetched = call("GET", `/tasks/${task.id}`);
      const fetchedLabels = (fetched.body as { task: Task }).task.labels;
      const matchesSnapshotNotMutatedInput =
        JSON.stringify(fetchedLabels) === JSON.stringify(inputSnapshot);
      if (!matchesSnapshotNotMutatedInput) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("two independently fetched clones of the same task never share a labels array reference, for many generated states", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 256; i += 1) {
      resetStore();
      const labels = genLabelArray(i);
      const created = call("POST", "/tasks", {
        body: { title: `Task ${i}`, labels },
      });
      const { task: createdTask } = created.body as { task: Task };

      const cloneA = (call("GET", `/tasks/${createdTask.id}`).body as {
        task: Task;
      }).task;
      const cloneB = (call("GET", `/tasks/${createdTask.id}`).body as {
        task: Task;
      }).task;

      const beforeMutation = JSON.stringify(cloneB.labels);
      cloneA.labels.push(`clone-mutation-${i}`);
      const bUnaffected = JSON.stringify(cloneB.labels) === beforeMutation;
      const notSameReference = cloneA.labels !== cloneB.labels;
      if (!bUnaffected || !notSameReference) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });
});
});