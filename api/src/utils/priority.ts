import type { Task } from "../types";
import { daysUntilDue } from "./dates";

/**
 * Urgency score: higher means "work on this sooner".
 *
 * A task due exactly `now` (or already overdue) is treated as at least as
 * urgent as a task due tomorrow: the divisor in the urgency boost is clamped
 * to a minimum of 1 so days <= 1 (today, or overdue) share the same boost as
 * days === 1, instead of dividing by zero or shrinking the boost toward 0.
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
  return statusWeight + assignmentWeight + 100 / Math.max(days, 1);
}