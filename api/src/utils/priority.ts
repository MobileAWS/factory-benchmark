import type { Task } from "../types";
import { daysUntilDue } from "./dates";

/**
 * Urgency score: higher means "work on this sooner".
 *
 * `days <= 0` (due today or overdue) is treated as at least as urgent as
 * `days === 1` (due tomorrow) via `Math.max(days, 1)`, which also keeps the
 * urgency term finite for every finite `days` value, fixing the previous
 * divide-by-zero when a task was due exactly now (`days === 0`), which used
 * to produce `Infinity`.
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
  const urgency = 100 / Math.max(days, 1);
  return statusWeight + assignmentWeight + urgency;
}