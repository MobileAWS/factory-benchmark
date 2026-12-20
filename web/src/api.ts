import type { CreateTaskInput, Task, User } from "./types";

const BASE_URL = "http://localhost:4000";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${BASE_URL}${path}`, init);
  if (!response.ok) {
    throw new Error(`request failed: ${response.status}`);
  }
  return (await response.json()) as T;
}

export async function listTasks(): Promise<Task[]> {
  const body = await request<{ tasks: Task[] }>("/tasks");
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