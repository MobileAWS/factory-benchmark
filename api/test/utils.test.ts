import { describe, expect, it } from "vitest";
import {
  daysUntilDue,
  formatDueDate,
  isOverdue,
} from "../src/utils/dates";

const now = new Date("2026-06-15T12:00:00.000Z");

describe("date utilities", () => {
  it("computes whole days until a due date", () => {
    expect(daysUntilDue("2026-06-16T12:00:00.000Z", now)).toBe(1);
    expect(daysUntilDue("2026-06-20T12:00:00.000Z", now)).toBe(5);
    expect(daysUntilDue("2026-06-14T12:00:00.000Z", now)).toBe(-1);
  });

  it("flags unfinished past-due tasks as overdue", () => {
    expect(
      isOverdue({ dueDate: "2026-06-14T12:00:00.000Z", status: "todo" }, now),
    ).toBe(true);
    expect(
      isOverdue({ dueDate: "2026-06-14T12:00:00.000Z", status: "done" }, now),
    ).toBe(false);
    expect(isOverdue({ dueDate: null, status: "todo" }, now)).toBe(false);
    expect(
      isOverdue({ dueDate: "2026-06-20T12:00:00.000Z", status: "todo" }, now),
    ).toBe(false);
  });

  it("formats a due date as an ISO day", () => {
    expect(formatDueDate("2026-06-20T23:30:00.000Z")).toBe("2026-06-20");
    expect(formatDueDate(null)).toBe("No due date");
  });
});