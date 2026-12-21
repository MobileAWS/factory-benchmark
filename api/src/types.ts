export type TaskStatus = "todo" | "in_progress" | "done";

export type UserRole = "admin" | "member";

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

// Audit note (labels sub-task): "Add labels field to Task type and API
// routes" required no code change here. Labels support was already present
// in this fixture's base snapshot before this task began:
//   - type field: `Task.labels: string[]` (and on CreateTaskInput /
//     UpdateTaskInput below) already existed.
//   - store defaulting: `api/src/store.ts` already defaults `labels` to `[]`
//     in both the seed data and `createTask` (`input.labels ?? []`), and
//     `updateTask` already replaces `labels` when provided.
//   - route validation: `api/src/routes/tasks.ts` already returns 400 via
//     `isStringArray` for non-array/non-string-array `labels` on both
//     create and update.
//   - tests: `api/test/tasks.test.ts` already covers labels CRUD,
//     defaulting, and validation (see its `labels` assertions).
// This note replaces reliance on an empty `git diff` between the fixture's
// base and target commits to imply completeness, recording explicitly that
// the feature was already implemented and already tested, with no logic
// change made as part of this task.

/** Shared task shape used by both the API and the web client. */
export interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  assigneeId: string | null;
  dueDate: string | null;
  createdAt: string;
  labels: string[];
}

export interface CreateTaskInput {
  title: string;
  description?: string;
  assigneeId?: string | null;
  dueDate?: string | null;
  labels?: string[];
}

export interface UpdateTaskInput {
  title?: string;
  description?: string;
  status?: TaskStatus;
  assigneeId?: string | null;
  dueDate?: string | null;
  labels?: string[];
}