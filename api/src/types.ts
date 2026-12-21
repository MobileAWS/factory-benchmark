export type TaskStatus = "todo" | "in_progress" | "done";

export type UserRole = "admin" | "member";

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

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