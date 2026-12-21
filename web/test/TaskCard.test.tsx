import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TaskCard } from "../src/components/TaskCard";
import type { Task } from "../src/types";

const task: Task = {
  id: "t1",
  title: "Fix the login bug",
  description: "Users cannot sign in with SSO.",
  status: "in_progress",
  assigneeId: "u2",
  dueDate: "2099-03-01",
  createdAt: "2026-01-01T09:00:00.000Z",
  labels: [],
};

describe("TaskCard", () => {
  it("renders the shared Task fields", () => {
    const html = renderToStaticMarkup(<TaskCard task={task} />);
    expect(html).toContain("Fix the login bug");
    expect(html).toContain("in_progress");
    expect(html).toContain("Assigned to u2");
    expect(html).toContain("2099-03-01");
  });

  it("renders an unassigned task without a due date", () => {
    const html = renderToStaticMarkup(
      <TaskCard
        task={{ ...task, assigneeId: null, dueDate: null, description: "" }}
      />,
    );
    expect(html).toContain("Unassigned");
    expect(html).toContain("No due date");
  });
});