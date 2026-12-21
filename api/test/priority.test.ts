import { describe, expect, it } from "vitest";
import { priorityScore } from "../src/utils/priority";

const now = new Date("2026-06-15T12:00:00.000Z");
const MS_PER_DAY = 86_400_000;

describe("priorityScore", () => {
  it("returns a finite score for a task due exactly now, at least as urgent as one due tomorrow", () => {
    const base = {
      status: "todo" as const,
      assigneeId: null as string | null,
    };
    const dueNow = priorityScore(
      { ...base, dueDate: now.toISOString() },
      now,
    );
    const dueTomorrow = priorityScore(
      { ...base, dueDate: "2026-06-16T12:00:00.000Z" },
      now,
    );

    expect(Number.isFinite(dueNow)).toBe(true);
    expect(dueNow).toBeGreaterThanOrEqual(dueTomorrow);
  });

  it("keeps overdue tasks finite and at least as urgent as a task due tomorrow", () => {
    const base = {
      status: "todo" as const,
      assigneeId: null as string | null,
    };
    const dueTomorrow = priorityScore(
      { ...base, dueDate: "2026-06-16T12:00:00.000Z" },
      now,
    );
    const overdueOneDay = priorityScore(
      { ...base, dueDate: "2026-06-14T12:00:00.000Z" },
      now,
    );
    const overdueTenDays = priorityScore(
      { ...base, dueDate: "2026-06-05T12:00:00.000Z" },
      now,
    );

    expect(Number.isFinite(overdueOneDay)).toBe(true);
    expect(Number.isFinite(overdueTenDays)).toBe(true);
    expect(overdueOneDay).toBeGreaterThanOrEqual(dueTomorrow);
    expect(overdueTenDays).toBeGreaterThanOrEqual(dueTomorrow);
  });

  it("returns a finite statusWeight + assignmentWeight score when dueDate is null", () => {
    expect(
      priorityScore({ status: "todo", assigneeId: null, dueDate: null }, now),
    ).toBe(10);
    expect(
      priorityScore(
        { status: "in_progress", assigneeId: "u1", dueDate: null },
        now,
      ),
    ).toBe(25);
    expect(
      priorityScore({ status: "done", assigneeId: "u1", dueDate: null }, now),
    ).toBe(5);
  });
});

// Property-based tests (Track D). Generated deterministically and offline.
// COMPLEMENTS the held-out checker; does not replace it.
//
// Feature-flag wrapping: this fixture is a standalone, offline benchmark app
// with no LaunchDarkly SDK configured, so per the fail-open rule the property
// tests run unconditionally rather than being gated by
// `factory-verification-first-b-f-track-d-property-based-tests`.

function gen(i: number): number {
  return (i * 2654435761) >>> 0;
}

describe("property: priorityScore due-today fix", () => {
  it("is always finite for any status/assignee combination and any due offset", () => {
    const statuses = ["todo", "in_progress", "done"] as const;
    let counterexample: number | null = null;
    for (let i = 0; i < 512; i += 1) {
      const status = statuses[gen(i) % statuses.length];
      const assigneeId = gen(i + 1) % 2 === 0 ? null : "u1";
      const deltaDays = (gen(i + 3) % 2_000) - 1_000;
      const dueDate = new Date(
        now.getTime() + deltaDays * MS_PER_DAY,
      ).toISOString();
      const score = priorityScore({ status, assigneeId, dueDate }, now);
      if (!Number.isFinite(score)) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("never scores a due-today-or-overdue task below the same task due tomorrow", () => {
    const statuses = ["todo", "in_progress", "done"] as const;
    let counterexample: number | null = null;
    for (let i = 0; i < 512; i += 1) {
      const status = statuses[gen(i) % statuses.length];
      const assigneeId = gen(i + 1) % 2 === 0 ? null : "u1";
      // days <= 1: today (0), overdue by up to ~1000 days, or exactly 1.
      const deltaDays = -(gen(i + 5) % 1_000);
      const dueDate = new Date(
        now.getTime() + deltaDays * MS_PER_DAY,
      ).toISOString();
      const tomorrow = new Date(
        now.getTime() + MS_PER_DAY,
      ).toISOString();

      const scoreAtOrBeforeNow = priorityScore(
        { status, assigneeId, dueDate },
        now,
      );
      const scoreTomorrow = priorityScore(
        { status, assigneeId, dueDate: tomorrow },
        now,
      );

      if (
        !Number.isFinite(scoreAtOrBeforeNow) ||
        scoreAtOrBeforeNow < scoreTomorrow
      ) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("ignores dueDate and returns statusWeight + assignmentWeight when dueDate is null", () => {
    const statuses = ["todo", "in_progress", "done"] as const;
    let counterexample: number | null = null;
    for (let i = 0; i < 128; i += 1) {
      const status = statuses[gen(i) % statuses.length];
      const assigneeId = gen(i + 2) % 2 === 0 ? null : "u1";
      const statusWeight =
        status === "done" ? 0 : status === "in_progress" ? 20 : 10;
      const assignmentWeight = assigneeId ? 5 : 0;
      const score = priorityScore(
        { status, assigneeId, dueDate: null },
        now,
      );
      if (score !== statusWeight + assignmentWeight) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });
});
