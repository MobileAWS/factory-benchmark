import type { CreateTaskInput, Task, TaskStatus, TaskWithMeta, User } from "./types";

const BASE_URL = "http://localhost:4000";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${BASE_URL}${path}`, init);
  if (!response.ok) {
    throw new Error(`request failed: ${response.status}`);
  }
  return (await response.json()) as T;
}

export interface ListTasksOptions {
  status?: TaskStatus;
  sort?: "priority" | "dueDate";
}

/**
 * Fetches tasks from the API. Forwards `status`/`sort` as query string
 * parameters to `GET /tasks` (the contract published by the
 * api_tasks_filter_sort recipe). Calling with no arguments preserves the
 * pre-existing default behavior (no filtering, creation-order sort).
 */
export async function listTasks(options?: ListTasksOptions): Promise<TaskWithMeta[]> {
  const params = new URLSearchParams();
  if (options?.status !== undefined) {
    params.set("status", options.status);
  }
  if (options?.sort !== undefined) {
    params.set("sort", options.sort);
  }
  const query = params.toString();
  const path = query ? `/tasks?${query}` : "/tasks";
  const body = await request<{ tasks: TaskWithMeta[] }>(path);
  return body.tasks;
}

export async function createTask(input: CreateTaskInput): Promise<Task> {
  const body = await request<{ task: Task }>("/tasks", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  return body.task;
}

export async function listUsers(): Promise<User[]> {
  const body = await request<{ users: User[] }>("/users");
  return body.users;
}

/**
 * Searches tasks via `GET /tasks/search?q=...`. Mirrors `listTasks` in
 * shape: the API decorates search results with the same `overdue`/
 * `dueLabel` scheduling metadata (but not `priorityScore`, which is only
 * computed for the main `/tasks` list).
 */
export async function searchTasks(
  query: string,
): Promise<Array<Task & Pick<TaskWithMeta, "overdue" | "dueLabel">>> {
  const body = await request<{
    tasks: Array<Task & Pick<TaskWithMeta, "overdue" | "dueLabel">>;
  }>(`/tasks/search?q=${encodeURIComponent(query)}`);
  return body.tasks;
}