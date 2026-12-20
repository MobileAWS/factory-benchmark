import type {
  CreateTaskInput,
  Task,
  TaskStatus,
  UpdateTaskInput,
  User,
} from "./types";

const seedUsers: User[] = [
  { id: "u1", name: "Ada Lovelace", email: "ada@example.com", role: "admin" },
  { id: "u2", name: "Grace Hopper", email: "grace@example.com", role: "member" },
  { id: "u3", name: "Alan Turing", email: "alan@example.com", role: "member" },
];

const seedTasks: Task[] = [
  {
    id: "t1",
    title: "Set up CI",
    description: "Add a CI pipeline that runs the test suite on every push.",
    status: "done",
    assigneeId: "u1",
    dueDate: "2099-01-15",
    createdAt: "2026-01-01T09:00:00.000Z",
  },
  {
    id: "t2",
    title: "Design the data schema",
    description: "Sketch the task and user tables before building the API.",
    status: "in_progress",
    assigneeId: "u2",
    dueDate: "2099-02-01",
    createdAt: "2026-01-02T09:00:00.000Z",
  },
  {
    id: "t3",
    title: "Write onboarding docs",
    description: "Explain how a new teammate runs the app locally.",
    status: "todo",
    assigneeId: null,
    dueDate: null,
    createdAt: "2026-01-03T09:00:00.000Z",
  },
];

let users: User[] = [];
let tasks: Task[] = [];
let nextTaskNumber = 1;

function cloneTask(task: Task): Task {
  return { ...task };
}

export function resetStore(): void {
  users = seedUsers.map((user) => ({ ...user }));
  tasks = seedTasks.map((task) => ({ ...task }));
  nextTaskNumber = tasks.length + 1;
}

export interface TaskFilter {
  status?: TaskStatus;
  assigneeId?: string;
}

/** Returns true when a task matches every criterion present in the filter. */
function matchesFilter(task: Task, filter?: TaskFilter): boolean {
  if (!filter) {
    return true;
  }
  if (filter.status !== undefined && task.status !== filter.status) {
    return false;
  }
  if (filter.assigneeId !== undefined && task.assigneeId !== filter.assigneeId) {
    return false;
  }
  return true;
}

export function listTasks(filter?: TaskFilter): Task[] {
  return tasks.filter((task) => matchesFilter(task, filter)).map(cloneTask);
}

export function getTask(id: string): Task | undefined {
  const task = tasks.find((candidate) => candidate.id === id);
  return task ? cloneTask(task) : undefined;
}

export function createTask(input: CreateTaskInput): Task {
  const task: Task = {
    id: `t${nextTaskNumber++}`,
    title: input.title,
    description: input.description ?? "",
    status: "todo",
    assigneeId: input.assigneeId ?? null,
    dueDate: input.dueDate ?? null,
    createdAt: new Date().toISOString(),
  };
  tasks.push(task);
  return cloneTask(task);
}

export function updateTask(
  id: string,
  input: UpdateTaskInput,
): Task | undefined {
  const task = tasks.find((candidate) => candidate.id === id);
  if (!task) {
    return undefined;
  }
  if (input.title !== undefined) {
    task.title = input.title;
  }
  if (input.description !== undefined) {
    task.description = input.description;
  }
  if (input.status !== undefined) {
    task.status = input.status;
  }
  if (input.assigneeId !== undefined) {
    task.assigneeId = input.assigneeId;
  }
  if (input.dueDate !== undefined) {
    task.dueDate = input.dueDate;
  }
  return cloneTask(task);
}

export function deleteTask(id: string): boolean {
  const index = tasks.findIndex((candidate) => candidate.id === id);
  if (index === -1) {
    return false;
  }
  tasks.splice(index, 1);
  return true;
}

export function listUsers(): User[] {
  return users.map((user) => ({ ...user }));
}

export function getUser(id: string): User | undefined {
  const user = users.find((candidate) => candidate.id === id);
  return user ? { ...user } : undefined;
}

resetStore();