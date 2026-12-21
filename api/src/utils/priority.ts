import type { Task } from "../types";
import { daysUntilDue } from "./dates";

/**
 * Urgency score: higher means "work on this sooner".
 *
 * DELIBERATE BUG (benchmark bug-fix target): a task due exactly `now` divides
 * by zero, so its score is Infinity. That poisons sorting and serialises as
 * `null` in JSON. The edge is intentionally not covered by the fixture tests.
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
  return statusWeight + assignmentWeight + 100 / days;
}