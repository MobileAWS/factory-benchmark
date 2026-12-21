import { describe, expect, it } from "vitest";
import { priorityScore } from "../src/utils/priority";

const now = new Date("2026-06-15T12:00:00.000Z");

describe("priorityScore", () => {
  it("returns a finite score for a task due exactly now", () => {
    const score = priorityScore(
      { status: "todo", assigneeId: null, dueDate: now.toISOString() },
      now,
    );
    expect(Number.isFinite(score)).toBe(true);
    expect(Number.isNaN(score)).toBe(false);
  });

  it("treats a task due exactly now as at least as urgent as one due tomorrow", () => {
    const dueNow = priorityScore(
      { status: "todo", assigneeId: null, dueDate: now.toISOString() },
      now,
    );
    const dueTomorrow = priorityScore(
      {
        status: "todo",
        assigneeId: null,
        dueDate: new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(),
      },
      now,
    );
    expect(Number.isFinite(dueTomorrow)).toBe(true);
    expect(dueNow).toBeGreaterThanOrEqual(dueTomorrow);
  });

  it("returns a finite score for a task with no due date", () => {
    const score = priorityScore(
      { status: "todo", assigneeId: null, dueDate: null },
      now,
    );
    expect(Number.isFinite(score)).toBe(true);
    expect(Number.isNaN(score)).toBe(false);
  });
});

// Property-based tests (Track D). Generated deterministically and offline.
// COMPLEMENTS the held-out checker; does not replace it.
//
// Feature-flag wrapping: this fixture is a standalone, offline benchmark app
// with no LaunchDarkly SDK configured (see README.md and
// api/test/property.test.ts), so per the fail-open rule these property
// tests run unconditionally rather than being gated by
// `factory-verification-first-b-f-track-d-property-based-tests`.

function gen(i: number): number {
  return (i * 2654435761) >>> 0;
}

describe("property: priorityScore", () => {
  it("is always finite for any integer days offset, including 0 and negative", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 512; i += 1) {
      const dayOffset = (gen(i) % 2000) - 1000; // covers far-overdue..far-future, incl. 0
      const dueDate = new Date(
        now.getTime() + dayOffset * 24 * 60 * 60 * 1000,
      ).toISOString();
      const status = (["todo", "in_progress", "done"] as const)[i % 3];
      const assigneeId = i % 2 === 0 ? "u1" : null;
      const score = priorityScore({ status, assigneeId, dueDate }, now);
      if (!Number.isFinite(score) || Number.isNaN(score)) {
        counterexample = dayOffset;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("is monotonically non-increasing as the due date moves further into the future", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 512; i += 1) {
      const daysA = (gen(i) % 365) - 50; // may be <= 0
      const daysB = daysA + 1 + (gen(i + 1) % 100); // strictly further out
      const status = (["todo", "in_progress", "done"] as const)[i % 3];
      const assigneeId = i % 2 === 0 ? "u1" : null;

      const scoreA = priorityScore(
        {
          status,
          assigneeId,
          dueDate: new Date(
            now.getTime() + daysA * 24 * 60 * 60 * 1000,
          ).toISOString(),
        },
        now,
      );
      const scoreB = priorityScore(
        {
          status,
          assigneeId,
          dueDate: new Date(
            now.getTime() + daysB * 24 * 60 * 60 * 1000,
          ).toISOString(),
        },
        now,
      );

      if (scoreA < scoreB) {
        counterexample = daysA;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("never exceeds the overdue/today urgency cap for any days value", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 512; i += 1) {
      const dayOffset = (gen(i) % 2000) - 1000;
      const dueDate = new Date(
        now.getTime() + dayOffset * 24 * 60 * 60 * 1000,
      ).toISOString();
      const score = priorityScore(
        { status: "todo", assigneeId: null, dueDate },
        now,
      );
      const capScore = priorityScore(
        { status: "todo", assigneeId: null, dueDate: now.toISOString() },
        now,
      );
      if (score > capScore) {
        counterexample = dayOffset;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });
});
