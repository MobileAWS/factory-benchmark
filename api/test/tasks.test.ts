import { beforeEach, describe, expect, it } from "vitest";
import { handleTasks } from "../src/routes/tasks";
import { resetStore } from "../src/store";
import type { Task } from "../src/types";

function call(
  method: string,
  path: string,
  options: { query?: Record<string, string>; body?: unknown } = {},
) {
  return handleTasks({
    method,
    path,
    query: options.query ?? {},
    body: options.body ?? null,
  });
}

beforeEach(() => {
  resetStore();
});

describe("tasks routes", () => {
  it("lists the seeded tasks", () => {
    const response = call("GET", "/tasks");
    expect(response.status).toBe(200);
    const { tasks } = response.body as { tasks: Array<Task & { dueLabel: string }> };
    expect(tasks).toHaveLength(3);
    expect(tasks.map((task) => task.id)).toEqual(["t1", "t2", "t3"]);
    expect(tasks[2].dueLabel).toBe("No due date");
  });

  it("creates a task with defaults", () => {
    const response = call("POST", "/tasks", {
      body: { title: "  Ship the release  " },
    });
    expect(response.status).toBe(201);
    const { task } = response.body as { task: Task };
    expect(task.title).toBe("Ship the release");
    expect(task.status).toBe("todo");
    expect(task.description).toBe("");
    expect(task.assigneeId).toBeNull();
    expect(task.dueDate).toBeNull();

    const fetched = call("GET", `/tasks/${task.id}`);
    expect(fetched.status).toBe(200);
  });

  it("rejects a task without a title", () => {
    expect(call("POST", "/tasks", { body: { description: "nope" } }).status).toBe(
      400,
    );
    expect(call("POST", "/tasks", { body: { title: "   " } }).status).toBe(400);
  });

  it("rejects an unknown assignee", () => {
    const response = call("POST", "/tasks", {
      body: { title: "Pairing", assigneeId: "nobody" },
    });
    expect(response.status).toBe(400);
    expect((response.body as { error: string }).error).toBe("unknown assignee");
  });

  it("updates and deletes a task", () => {
    const patched = call("PATCH", "/tasks/t3", {
      body: { status: "in_progress", assigneeId: "u3" },
    });
    expect(patched.status).toBe(200);
    const { task } = patched.body as { task: Task };
    expect(task.status).toBe("in_progress");
    expect(task.assigneeId).toBe("u3");

    expect(call("DELETE", "/tasks/t3").status).toBe(200);
    expect(call("GET", "/tasks/t3").status).toBe(404);
  });

  it("returns 404 for unknown tasks", () => {
    expect(call("GET", "/tasks/missing").status).toBe(404);
    expect(call("PATCH", "/tasks/missing", { body: { title: "x" } }).status).toBe(
      404,
    );
    expect(call("DELETE", "/tasks/missing").status).toBe(404);
  });

  it("validates status on update", () => {
    const response = call("PATCH", "/tasks/t3", { body: { status: "blocked" } });
    expect(response.status).toBe(400);
  });
});