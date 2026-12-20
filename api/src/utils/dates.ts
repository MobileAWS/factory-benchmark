import type { Task } from "../types";

export const MS_PER_DAY = 86_400_000;

/** Whole days from `now` until the ISO due date (negative when overdue). */
export function daysUntilDue(dueDate: string, now: Date): number {
  const due = new Date(dueDate).getTime();
  return Math.ceil((due - now.getTime()) / MS_PER_DAY);
}

/** True when an unfinished task's due date is already in the past. */
export function isOverdue(
  task: Pick<Task, "dueDate" | "status">,
  now: Date,
): boolean {
  if (!task.dueDate || task.status === "done") {
    return false;
  }
  return new Date(task.dueDate).getTime() < now.getTime();
}

export function formatDueDate(dueDate: string | null): string {
  if (!dueDate) {
    return "No due date";
  }
  return new Date(dueDate).toISOString().slice(0, 10);
}