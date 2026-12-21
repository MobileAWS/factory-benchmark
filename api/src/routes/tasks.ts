import { jsonError, type Request, type Response, isRecord } from "../http";
import {
  createTask,
  deleteTask,
  getTask,
  getUser,
  listTasks,
  updateTask,
} from "../store";
import type { TaskStatus } from "../types";
import { daysUntilDue, formatDueDate, isOverdue } from "../utils/dates";
import { priorityScore } from "../utils/priority";

const STATUSES: TaskStatus[] = ["todo", "in_progress", "done"];
const SORT_VALUES = ["priority", "dueDate"] as const;
type SortValue = (typeof SORT_VALUES)[number];

function isStatus(value: unknown): value is TaskStatus {
  return typeof value === "string" && STATUSES.includes(value as TaskStatus);
}

function isSortValue(value: unknown): value is SortValue {
  return typeof value === "string" && (SORT_VALUES as readonly string[]).includes(value);
}

function listTasksResponse(req: Request): Response {
  const { status, assigneeId, sort } = req.query;
  if (status !== undefined && !isStatus(status)) {
    return jsonError(400, "invalid status");
  }
  if (sort !== undefined && !isSortValue(sort)) {
    return jsonError(400, "invalid sort");
  }

  const now = new Date();
  let filtered = listTasks();
  if (status !== undefined) {
    filtered = filtered.filter((task) => task.status === status);
  }
  if (assigneeId !== undefined) {
    filtered = filtered.filter((task) => task.assigneeId === assigneeId);
  }
  let tasks = filtered.map((task) => ({
    ...task,
    overdue: isOverdue(task, now),
    dueLabel: formatDueDate(task.dueDate),
    priorityScore: priorityScore(task, now),
  }));

  if (sort === "priority") {
    tasks = [...tasks].sort((a, b) => b.priorityScore - a.priorityScore);
  } else if (sort === "dueDate") {
    tasks = [...tasks].sort((a, b) => {
      if (a.dueDate === null && b.dueDate === null) {
        return 0;
      }
      if (a.dueDate === null) {
        return 1;
      }
      if (b.dueDate === null) {
        return -1;
      }
      return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
    });
  }

  return { status: 200, body: { tasks } };
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === "string");
}

/** Parses a required positive-integer `days` query param, or returns null. */
function parsePositiveIntegerDays(raw: string | undefined): number | null {
  if (raw === undefined || raw === "") {
    return null;
  }
  if (!/^-?\d+$/.test(raw)) {
    return null;
  }
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    return null;
  }
  return value;
}

function dueSoonResponse(query: Record<string, string>): Response {
  const days = parsePositiveIntegerDays(query.days);
  if (days === null) {
    return jsonError(400, "days must be a positive integer");
  }
  const now = new Date();
  const tasks = listTasks()
    .filter((task) => task.status !== "done" && task.dueDate !== null)
    .filter((task) => daysUntilDue(task.dueDate as string, now) <= days)
    .sort(
      (a, b) =>
        new Date(a.dueDate as string).getTime() -
        new Date(b.dueDate as string).getTime(),
    );
  return { status: 200, body: { tasks } };
}

function searchTasksResponse(query: Record<string, string>): Response {
  const q = typeof query.q === "string" ? query.q.trim() : "";
  if (!q) {
    return jsonError(400, "q is required");
  }
  const needle = q.toLowerCase();
  const now = new Date();
  const tasks = listTasks()
    .filter(
      (task) =>
        task.title.toLowerCase().includes(needle) ||
        task.description.toLowerCase().includes(needle),
    )
    .map((task) => ({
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
  if (body.labels !== undefined && !isStringArray(body.labels)) {
    return jsonError(400, "labels must be an array of strings");
  }
  const task = createTask({
    title: body.title.trim(),
    description: body.description as string | undefined,
    assigneeId: body.assigneeId as string | null | undefined,
    dueDate: body.dueDate as string | null | undefined,
    labels: body.labels as string[] | undefined,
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
  if (body.labels !== undefined && !isStringArray(body.labels)) {
    return jsonError(400, "labels must be an array of strings");
  }
  const task = updateTask(id, {
    title: body.title as string | undefined,
    description: body.description as string | undefined,
    status: body.status as TaskStatus | undefined,
    assigneeId: body.assigneeId as string | null | undefined,
    dueDate: body.dueDate as string | null | undefined,
    labels: body.labels as string[] | undefined,
  });
  if (!task) {
    return jsonError(404, "task not found");
  }
  return { status: 200, body: { task } };
}

export function handleTasks(req: Request): Response {
  if (req.path === "/tasks" && req.method === "GET") {
    return listTasksResponse(req);
  }
  if (req.path === "/tasks" && req.method === "POST") {
    return createTaskResponse(req.body);
  }
  if (req.path === "/tasks/due-soon" && req.method === "GET") {
    return dueSoonResponse(req.query);
  }
  if (req.path === "/tasks/search" && req.method === "GET") {
    return searchTasksResponse(req.query);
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