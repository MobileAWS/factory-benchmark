import { useState } from "react";
import type { CreateTaskInput, User } from "../types";
import { parseLabels } from "../labels";

// No LaunchDarkly SDK is configured in this fixture (standalone offline
// benchmark app, no `launchdarkly-react-client-sdk` dependency), so per the
// fail-open rule the labels input below ships unconditionally rather than
// being gated by `factory-verification-first-b-f-track-d-property-based-tests`.

export function TaskForm({
  users,
  onSubmit,
}: {
  users: User[];
  onSubmit: (input: CreateTaskInput) => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [labels, setLabels] = useState("");

  return (
    <form
      className="task-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!title.trim()) {
          return;
        }
        onSubmit({
          title: title.trim(),
          description,
          assigneeId: assigneeId || null,
          dueDate: dueDate || null,
          labels: parseLabels(labels),
        });
        setTitle("");
        setDescription("");
        setAssigneeId("");
        setDueDate("");
        setLabels("");
      }}
    >
      <label>
        Title
        <input
          name="title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          required
        />
      </label>
      <label>
        Description
        <textarea
          name="description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
      </label>
      <label>
        Assignee
        <select
          name="assigneeId"
          value={assigneeId}
          onChange={(event) => setAssigneeId(event.target.value)}
        >
          <option value="">Unassigned</option>
          {users.map((user) => (
            <option key={user.id} value={user.id}>
              {user.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Due date
        <input
          name="dueDate"
          type="date"
          value={dueDate}
          onChange={(event) => setDueDate(event.target.value)}
        />
      </label>
      <label>
        Labels
        <input
          name="labels"
          value={labels}
          placeholder="e.g. urgent, backend"
          onChange={(event) => setLabels(event.target.value)}
        />
      </label>
      <button type="submit">Add task</button>
    </form>
  );
}