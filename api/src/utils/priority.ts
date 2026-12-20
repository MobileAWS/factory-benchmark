import type { Task } from "../types";
import { daysUntilDue } from "./dates";

/**
 * Urgency score: higher means "work on this sooner".
 *
 * A task due exactly `now` (days === 0) used to divide by zero and score
 * Infinity, which poisoned sorting and serialised as `null` in JSON. The
 * divisor is now clamped to a minimum of 1 for non-overdue tasks, so a task
 * due today gets the same urgency boost as one due tomorrow (the maximum
 * finite boost on the non-overdue side), while overdue tasks (negative
 * `days`) keep using the real divisor so they remain more urgent than a task
 * due today, exactly as the non-zero-day behavior already intended.
 */
export function priorityScore(
  task: Pick<Task, "status" | "assigneeId" | "dueDate">,
  now: Date,
): number {
  const statusWeight =
    task.status === "done" ? 0 : task.status === "in_progress" ? 20 : 10;
  const assignmentWeight = task.assigneeId ? 5 : 0;
  if (!task.dueDate) {
    return statusWeight + assignmentWeight;
  }
  const days = daysUntilDue(task.dueDate, now);
  const urgencyDivisor = days < 0 ? days : Math.max(days, 1);
  return statusWeight + assignmentWeight + 100 / urgencyDivisor;
}