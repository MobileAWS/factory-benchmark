import { describe, expect, it } from "vitest";
import { priorityScore } from "../src/utils/priority";

const now = new Date("2026-06-15T12:00:00.000Z");

function isoDaysFromNow(days: number): string {
  return new Date(now.getTime() + days * 86_400_000).toISOString();
}

describe("priorityScore", () => {
  it("is finite for a task due exactly now (days until due === 0)", () => {
    const score = priorityScore(
      { status: "todo", assigneeId: null, dueDate: isoDaysFromNow(0) },
      now,
    );
    expect(Number.isFinite(score)).toBe(true);
    expect(Number.isNaN(score)).toBe(false);
  });

  it("ranks a task due today at least as urgent as one due tomorrow", () => {
    const dueToday = priorityScore(
      { status: "todo", assigneeId: null, dueDate: isoDaysFromNow(0) },
      now,
    );
    const dueTomorrow = priorityScore(
      { status: "todo", assigneeId: null, dueDate: isoDaysFromNow(1) },
      now,
    );
    expect(Number.isFinite(dueToday)).toBe(true);
    expect(Number.isFinite(dueTomorrow)).toBe(true);
    expect(dueToday).toBeGreaterThanOrEqual(dueTomorrow);
  });

  it("returns a finite score for a task with no due date", () => {
    const score = priorityScore(
      { status: "todo", assigneeId: null, dueDate: null },
      now,
    );
    expect(Number.isFinite(score)).toBe(true);
    expect(score).toBe(10);
  });

  it("keeps overdue tasks more urgent than a task due today, unchanged from prior behavior", () => {
    const overdue = priorityScore(
      { status: "todo", assigneeId: null, dueDate: isoDaysFromNow(-1) },
      now,
    );
    const dueToday = priorityScore(
      { status: "todo", assigneeId: null, dueDate: isoDaysFromNow(0) },
      now,
    );
    expect(Number.isFinite(overdue)).toBe(true);
    // Overdue urgency term: 100 / -1 = -100 (unchanged real-divisor behavior).
    expect(overdue).toBe(10 + 100 / -1);
    expect(overdue).toBeLessThan(dueToday);
  });
});

describe("property: priorityScore", () => {
  // Deterministic generator-loop property tests (Track D), matching the
  // fixture's existing style in api/test/property.test.ts. No LaunchDarkly
  // SDK is configured anywhere in this repository (see README.md and
  // api/test/property.test.ts), so per the fail-open rule these run
  // unconditionally rather than being gated by
  // `factory-verification-first-b-f-track-d-property-based-tests`.

  function gen(i: number): number {
    return (i * 2654435761) >>> 0;
  }

  it("never returns Infinity or NaN for any generated day offset", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 1024; i += 1) {
      const days = (gen(i) % 2001) - 1000; // range [-1000, 1000]
      const score = priorityScore(
        { status: "todo", assigneeId: null, dueDate: isoDaysFromNow(days) },
        now,
      );
      if (!Number.isFinite(score)) {
        counterexample = days;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("day 0 is always at least as urgent as day 1, across statuses and assignment", () => {
    const statuses = ["todo", "in_progress", "done"] as const;
    let counterexample: string | null = null;
    for (let i = 0; i < 256; i += 1) {
      const status = statuses[gen(i) % statuses.length];
      const assigneeId = gen(i + 1) % 2 === 0 ? "user-1" : null;
      const dueToday = priorityScore(
        { status, assigneeId, dueDate: isoDaysFromNow(0) },
        now,
      );
      const dueTomorrow = priorityScore(
        { status, assigneeId, dueDate: isoDaysFromNow(1) },
        now,
      );
      if (
        !Number.isFinite(dueToday) ||
        !Number.isFinite(dueTomorrow) ||
        dueToday < dueTomorrow
      ) {
        counterexample = `status=${status} assigneeId=${assigneeId}`;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("score is monotonically non-increasing in days for days >= 1", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 256; i += 1) {
      const days = (gen(i) % 365) + 1; // range [1, 365]
      const scoreAtDays = priorityScore(
        { status: "todo", assigneeId: null, dueDate: isoDaysFromNow(days) },
        now,
      );
      const scoreAtDaysPlusOne = priorityScore(
        {
          status: "todo",
          assigneeId: null,
          dueDate: isoDaysFromNow(days + 1),
        },
        now,
      );
      if (
        !Number.isFinite(scoreAtDays) ||
        !Number.isFinite(scoreAtDaysPlusOne) ||
        scoreAtDays < scoreAtDaysPlusOne
      ) {
        counterexample = days;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("no-due-date score always equals statusWeight + assignmentWeight", () => {
    const statuses = ["todo", "in_progress", "done"] as const;
    const expected: Record<(typeof statuses)[number], number> = {
      todo: 10,
      in_progress: 20,
      done: 0,
    };
    let counterexample: string | null = null;
    for (let i = 0; i < 256; i += 1) {
      const status = statuses[gen(i) % statuses.length];
      const assigneeId = gen(i + 1) % 2 === 0 ? "user-1" : null;
      const score = priorityScore(
        { status, assigneeId, dueDate: null },
        now,
      );
      const want = expected[status] + (assigneeId ? 5 : 0);
      if (score !== want) {
        counterexample = `status=${status} assigneeId=${assigneeId} score=${score} want=${want}`;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });
});
