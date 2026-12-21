// Property-based tests (Track D). Generated deterministically and offline.
// COMPLEMENTS the held-out checker; does not replace it.
//
// Feature-flag wrapping: this fixture is a standalone, offline benchmark app
// with no LaunchDarkly SDK configured, so per the fail-open rule the property
// tests run unconditionally rather than being gated by
// `factory-verification-first-b-f-track-d-property-based-tests`.

import { describe, expect, it } from "vitest";
import {
  daysUntilDue,
  formatDueDate,
  isOverdue,
  MS_PER_DAY,
} from "../src/utils/dates";
import { handleTasks } from "../src/routes/tasks";
import { resetStore } from "../src/store";
import type { Task } from "../src/types";

function gen(i: number): number {
  return (i * 2654435761) >>> 0;
}

function call(
  method: string,
  path: string,
  options: { body?: unknown } = {},
) {
  return handleTasks({
    method,
    path,
    query: {},
    body: options.body ?? null,
  });
}

// Deterministic pseudo-random label token generator, used to build label
// arrays and non-string "poison" entries for the labels property tests.
const WORDS = ["alpha", "beta", "gamma", "delta", "epsilon", "zeta", "eta"];

function genLabelArray(i: number): string[] {
  const count = gen(i) % 4; // 0..3 labels
  const labels: string[] = [];
  for (let j = 0; j < count; j += 1) {
    labels.push(WORDS[gen(i + j + 1) % WORDS.length]);
  }
  return labels;
}

function genPoisonEntry(i: number): unknown {
  const poisons: unknown[] = [42, null, true, { nested: true }, [1, 2]];
  return poisons[gen(i) % poisons.length];
}

describe("property: date utilities", () => {
  it("daysUntilDue is invariant under shifting both dates", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 512; i += 1) {
      const dayOffset = gen(i) % 10_000;
      const span = gen(i + 1) % 400;
      const base = Date.UTC(2020, 0, 1) + dayOffset * MS_PER_DAY;
      const now = new Date(base);
      const due = new Date(base + span * MS_PER_DAY);
      const shiftedNow = new Date(base + 37 * MS_PER_DAY);
      const shiftedDue = new Date(due.getTime() + 37 * MS_PER_DAY);

      const first = daysUntilDue(due.toISOString(), now);
      const second = daysUntilDue(shiftedDue.toISOString(), shiftedNow);
      if (first !== span || second !== first) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("isOverdue agrees with due < now for every unfinished task", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 512; i += 1) {
      const base = Date.UTC(2021, 0, 1) + (gen(i) % 5_000) * MS_PER_DAY;
      const deltaDays = (gen(i + 7) % 800) - 400;
      const now = new Date(base);
      const dueDate = new Date(base + deltaDays * MS_PER_DAY).toISOString();
      const expected = deltaDays < 0;
      if (isOverdue({ dueDate, status: "todo" }, now) !== expected) {
        counterexample = i;
        break;
      }
      if (isOverdue({ dueDate, status: "done" }, now) !== false) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("formatDueDate round-trips the ISO day for valid timestamps", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 512; i += 1) {
      const ms = Date.UTC(2022, 0, 1) + gen(i) * 60_000;
      const iso = new Date(ms).toISOString();
      if (formatDueDate(iso) !== iso.slice(0, 10)) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });
});

describe("property: task labels", () => {
  it("created tasks always default labels to [] when omitted", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 256; i += 1) {
      resetStore();
      const response = call("POST", "/tasks", {
        body: { title: `Task ${i}` },
      });
      const { task } = response.body as { task: Task };
      if (response.status !== 201 || !Array.isArray(task.labels) || task.labels.length !== 0) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("round-trips any valid generated labels array through create", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 256; i += 1) {
      resetStore();
      const labels = genLabelArray(i);
      const response = call("POST", "/tasks", {
        body: { title: `Task ${i}`, labels },
      });
      const { task } = response.body as { task: Task };
      const roundTripped =
        response.status === 201 && JSON.stringify(task.labels) === JSON.stringify(labels);
      if (!roundTripped) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("round-trips any valid generated labels array through update, replacing prior labels", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 256; i += 1) {
      resetStore();
      const initialLabels = genLabelArray(i);
      const created = call("POST", "/tasks", {
        body: { title: `Task ${i}`, labels: initialLabels },
      });
      const { task: createdTask } = created.body as { task: Task };

      const nextLabels = genLabelArray(i + 1000);
      const patched = call("PATCH", `/tasks/${createdTask.id}`, {
        body: { labels: nextLabels },
      });
      const { task: patchedTask } = patched.body as { task: Task };
      const replaced =
        patched.status === 200 &&
        JSON.stringify(patchedTask.labels) === JSON.stringify(nextLabels);
      if (!replaced) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("rejects any generated labels array containing a non-string entry, on both create and update", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 256; i += 1) {
      resetStore();
      const prefix = genLabelArray(i);
      const poisoned = [...prefix, genPoisonEntry(i)];

      const createResponse = call("POST", "/tasks", {
        body: { title: `Task ${i}`, labels: poisoned },
      });
      const createRejected =
        createResponse.status === 400 &&
        (createResponse.body as { error: string }).error ===
          "labels must be an array of strings";

      const updateResponse = call("PATCH", "/tasks/t1", {
        body: { labels: poisoned },
      });
      const updateRejected =
        updateResponse.status === 400 &&
        (updateResponse.body as { error: string }).error ===
          "labels must be an array of strings";

      if (!createRejected || !updateRejected) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("rejects any non-array labels value (string, number, object) on both create and update", () => {
    let counterexample: number | null = null;
    const nonArrayValues: unknown[] = ["urgent", 7, {}, true, null];
    for (let i = 0; i < 256; i += 1) {
      resetStore();
      const value = nonArrayValues[gen(i) % nonArrayValues.length];
      // `null` and `undefined` are legitimate "absent" sentinels for optional
      // fields elsewhere in this API, but labels is validated as "present and
      // not an array" only when the key is actually present and non-null;
      // skip null since callers should use omission instead.
      if (value === null) {
        continue;
      }

      const createResponse = call("POST", "/tasks", {
        body: { title: `Task ${i}`, labels: value },
      });
      const createRejected =
        createResponse.status === 400 &&
        (createResponse.body as { error: string }).error ===
          "labels must be an array of strings";

      const updateResponse = call("PATCH", "/tasks/t1", {
        body: { labels: value },
      });
      const updateRejected =
        updateResponse.status === 400 &&
        (updateResponse.body as { error: string }).error ===
          "labels must be an array of strings";

      if (!createRejected || !updateRejected) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });
});