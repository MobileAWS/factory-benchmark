import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TaskForm } from "../src/components/TaskForm";
import type { User } from "../src/types";

const users: User[] = [
  { id: "u2", name: "Grace Hopper", email: "grace@example.com", role: "member" },
];

describe("TaskForm", () => {
  it("renders the task fields and assignee options", () => {
    const html = renderToStaticMarkup(
      <TaskForm users={users} onSubmit={() => undefined} />,
    );
    expect(html).toContain('name="title"');
    expect(html).toContain('name="description"');
    expect(html).toContain('name="assigneeId"');
    expect(html).toContain('name="dueDate"');
    expect(html).toContain("Grace Hopper");
    expect(html).toContain("Add task");
  });
});