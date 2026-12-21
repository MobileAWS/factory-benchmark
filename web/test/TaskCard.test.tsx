import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TaskCard } from "../src/components/TaskCard";
import type { TaskCardTask } from "../src/components/TaskCard";

const task: TaskCardTask = {
  id: "t1",
  title: "Fix the login bug",
  description: "Users cannot sign in with SSO.",
  status: "in_progress",
  assigneeId: "u2",
  dueDate: "2099-03-01",
  createdAt: "2026-01-01T09:00:00.000Z",
  labels: ["urgent", "backend"],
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

  it("shows an overdue badge when the task is overdue", () => {
    const html = renderToStaticMarkup(
      <TaskCard task={{ ...task, overdue: true }} />,
    );
    expect(html).toContain("task-overdue");
    expect(html).toContain("Overdue");
  });

  it("does not show an overdue badge when the task is not overdue", () => {
    const html = renderToStaticMarkup(
      <TaskCard task={{ ...task, overdue: false }} />,
    );
    expect(html).not.toContain("task-overdue");
  });

  it("does not show an overdue badge when overdue is absent (plain Task)", () => {
    const html = renderToStaticMarkup(<TaskCard task={task} />);
    expect(html).not.toContain("task-overdue");
  });

  it("renders the priorityScore as a rounded Priority label", () => {
    const html = renderToStaticMarkup(
      <TaskCard task={{ ...task, priorityScore: 23.7 }} />,
    );
    expect(html).toContain("Priority: 24");
  });

  it("omits the priority label when priorityScore is absent", () => {
    const html = renderToStaticMarkup(<TaskCard task={task} />);
    expect(html).not.toContain("Priority:");
  });

  it("prefers dueLabel over the raw dueDate when both are present", () => {
    const html = renderToStaticMarkup(
      <TaskCard task={{ ...task, dueLabel: "Mar 1, 2099" }} />,
    );
    expect(html).toContain("Mar 1, 2099");
  });

  it("renders labels as badges when present", () => {
    const html = renderToStaticMarkup(<TaskCard task={task} />);
    expect(html).toContain("task-labels");
    expect(html).toContain('class="task-label"');
    expect(html).toContain("urgent");
    expect(html).toContain("backend");
  });

  it("omits the labels container when a task has no labels", () => {
    const html = renderToStaticMarkup(<TaskCard task={{ ...task, labels: [] }} />);
    expect(html).not.toContain("task-labels");
    expect(html).not.toContain("task-label");
  });
});

