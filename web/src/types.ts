// The web app consumes the API's shared types directly so a type change
// ripples through both projects (the benchmark's type_ripple task relies on it).
export type {
  CreateTaskInput,
  Task,
  TaskStatus,
  UpdateTaskInput,
  User,
  UserRole,
} from "../../api/src/types";

import type { Task } from "../../api/src/types";

/**
 * Task shape as returned by `GET /tasks`, which decorates every task with
 * derived scheduling metadata (see api/src/routes/tasks.ts). The dashboard
 * UI (TaskCard, App) uses these fields to surface urgency at a glance.
 */
export interface TaskWithMeta extends Task {
  overdue: boolean;
  dueLabel: string;
  priorityScore: number;
}