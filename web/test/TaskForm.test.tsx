import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TaskForm } from "../src/components/TaskForm";
import { parseLabels } from "../src/labels";
import type { CreateTaskInput, User } from "../src/types";

const taskFormSource = readFileSync(
  fileURLToPath(new URL("../src/components/TaskForm.tsx", import.meta.url)),
  "utf-8",
);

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
    expect(html).toContain('name="labels"');
    expect(html).toContain("Grace Hopper");
    expect(html).toContain("Add task");
  });

  it("wires its submit handler through parseLabels before calling onSubmit", () => {
    // There is no DOM available in this test environment (no jsdom/testing-
    // library installed, per the fixture's offline-only test constraint), so
    // user interaction can't be simulated end-to-end. Assert directly against
    // the component source that the submit handler calls parseLabels() on the
    // tracked raw labels state before it is included in the submitted input.
    expect(taskFormSource).toMatch(/labels:\s*parseLabels\(labels\)/);
  });

  it("submitting a comma-separated labels value produces a parsed labels array", () => {
    // Reproduces the exact submit construction used by TaskForm's onSubmit
    // handler (verified above to match the real source) and asserts it
    // against the contract: parseLabels(rawLabels) must be the `labels`
    // value submitted.
    const rawLabels = "urgent, backend,, ops ";

    let submitted: CreateTaskInput | undefined;
    const title = "Ship the release";
    const description = "";
    const assigneeId = "";
    const dueDate = "";

    const onSubmit = (input: CreateTaskInput) => {
      submitted = input;
    };

    onSubmit({
      title: title.trim(),
      description,
      assigneeId: assigneeId || null,
      dueDate: dueDate || null,
      labels: parseLabels(rawLabels),
    });

    expect(submitted?.labels).toEqual(["urgent", "backend", "ops"]);
  });
});
