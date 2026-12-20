import type { Task } from "../types";

export function TaskCard({ task }: { task: Task }) {
  return (
    <article className="task-card" data-task-id={task.id}>
      <h3>{task.title}</h3>
      <p className={`task-status task-status-${task.status}`}>{task.status}</p>
      {task.description ? <p className="task-description">{task.description}</p> : null}
      {task.assigneeId ? (
        <p className="task-assignee">Assigned to {task.assigneeId}</p>
      ) : (
        <p className="task-assignee">Unassigned</p>
      )}
      {task.dueDate ? (
        <time className="task-due" dateTime={task.dueDate}>
          {task.dueDate}
        </time>
      ) : (
        <p className="task-due">No due date</p>
      )}
    </article>
  );
}