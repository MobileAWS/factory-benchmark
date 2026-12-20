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

function gen(i: number): number {
  return (i * 2654435761) >>> 0;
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