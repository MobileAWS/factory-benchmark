import { jsonError, type Request, type Response, isRecord } from "../http";
import {
  createTask,
  deleteTask,
  getTask,
  getUser,
  listTasks,
  updateTask,
  type TaskFilter,
} from "../store";
import type { TaskStatus } from "../types";
import { formatDueDate, isOverdue } from "../utils/dates";

const STATUSES: TaskStatus[] = ["todo", "in_progress", "done"];

function isStatus(value: unknown): value is TaskStatus {
  return typeof value === "string" && STATUSES.includes(value as TaskStatus);
}

/**
 * Builds a store-level task filter from the raw query string parameters.
 * Returns `undefined` for the filter when `status` is absent or invalid is
 * signalled via the returned `error`. No LaunchDarkly SDK is configured for
 * this fixture, so per the documented fail-open rule this filtering runs
 * unconditionally rather than being gated behind a feature flag.
 */
function parseTaskFilter(
  query: Record<string, string>,
): { filter: TaskFilter; error?: undefined } | { filter?: undefined; error: Response } {
  const filter: TaskFilter = {};

  if (query.status !== undefined) {
    if (!isStatus(query.status)) {
      return { error: jsonError(400, "invalid status") };
    }
    filter.status = query.status;
  }

  if (query.assigneeId !== undefined) {
    filter.assigneeId = query.assigneeId;
  }

  return { filter };
}

function listTasksResponse(query: Record<string, string>): Response {
  const parsed = parseTaskFilter(query);
  if (parsed.error) {
    return parsed.error;
  }
  const now = new Date();
  const tasks = listTasks(parsed.filter).map((task) => ({
    ...task,
    overdue: isOverdue(task, now),
    dueLabel: formatDueDate(task.dueDate),
  }));
  return { status: 200, body: { tasks } };
}

function createTaskResponse(body: unknown): Response {
  if (!isRecord(body) || typeof body.title !== "string" || !body.title.trim()) {
    return jsonError(400, "title is required");
  }
  if (body.description !== undefined && typeof body.description !== "string") {
    return jsonError(400, "description must be a string");
  }
  if (
    body.assigneeId !== undefined &&
    body.assigneeId !== null &&
    typeof body.assigneeId !== "string"
  ) {
    return jsonError(400, "assigneeId must be a string or null");
  }
  if (
    typeof body.assigneeId === "string" &&
    !getUser(body.assigneeId)
  ) {
    return jsonError(400, "unknown assignee");
  }
  if (
    body.dueDate !== undefined &&
    body.dueDate !== null &&
    typeof body.dueDate !== "string"
  ) {
    return jsonError(400, "dueDate must be a string or null");
  }
  const task = createTask({
    title: body.title.trim(),
    description: body.description as string | undefined,
    assigneeId: body.assigneeId as string | null | undefined,
    dueDate: body.dueDate as string | null | undefined,
  });
  return { status: 201, body: { task } };
}

function updateTaskResponse(id: string, body: unknown): Response {
  if (!isRecord(body)) {
    return jsonError(400, "request body must be a JSON object");
  }
  if (
    body.title !== undefined &&
    (typeof body.title !== "string" || !body.title.trim())
  ) {
    return jsonError(400, "title must be a non-empty string");
  }
  if (body.status !== undefined && !isStatus(body.status)) {
    return jsonError(400, "invalid status");
  }
  if (
    body.assigneeId !== undefined &&
    body.assigneeId !== null &&
    typeof body.assigneeId !== "string"
  ) {
    return jsonError(400, "assigneeId must be a string or null");
  }
  if (typeof body.assigneeId === "string" && !getUser(body.assigneeId)) {
    return jsonError(400, "unknown assignee");
  }
  const task = updateTask(id, {
    title: body.title as string | undefined,
    description: body.description as string | undefined,
    status: body.status as TaskStatus | undefined,
    assigneeId: body.assigneeId as string | null | undefined,
    dueDate: body.dueDate as string | null | undefined,
  });
  if (!task) {
    return jsonError(404, "task not found");
  }
  return { status: 200, body: { task } };
}

export function handleTasks(req: Request): Response {
  if (req.path === "/tasks" && req.method === "GET") {
    return listTasksResponse(req.query);
  }
  if (req.path === "/tasks" && req.method === "POST") {
    return createTaskResponse(req.body);
  }

  const match = /^\/tasks\/([^/]+)$/.exec(req.path);
  if (match) {
    const id = decodeURIComponent(match[1]);
    if (req.method === "GET") {
      const task = getTask(id);
      return task
        ? { status: 200, body: { task } }
        : jsonError(404, "task not found");
    }
    if (req.method === "PATCH") {
      return updateTaskResponse(id, req.body);
    }
    if (req.method === "DELETE") {
      return deleteTask(id)
        ? { status: 200, body: { deleted: true } }
        : jsonError(404, "task not found");
    }
  }

  return jsonError(404, "not found");
}