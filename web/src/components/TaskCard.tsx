import type { Task, TaskWithMeta } from "../types";

/**
 * TaskCard accepts a plain `Task` by default (e.g. right after creation,
 * before the next `GET /tasks` refresh) and optionally the scheduling
 * metadata the API decorates list responses with. Treating those fields as
 * optional keeps the component usable wherever only a bare `Task` is
 * available while still surfacing urgency once the metadata exists.
 */
export type TaskCardTask = Task &
  Partial<Pick<TaskWithMeta, "overdue" | "dueLabel" | "priorityScore">>;

export function TaskCard({ task }: { task: TaskCardTask }) {
  return (
    <article className="task-card" data-task-id={task.id}>
      <h3>{task.title}</h3>
      <p className={`task-status task-status-${task.status}`}>{task.status}</p>
      {task.overdue ? <p className="task-overdue">Overdue</p> : null}
      {typeof task.priorityScore === "number" ? (
        <p className="task-priority">Priority: {Math.round(task.priorityScore)}</p>
      ) : null}
      {task.description ? <p className="task-description">{task.description}</p> : null}
      {task.assigneeId ? (
        <p className="task-assignee">Assigned to {task.assigneeId}</p>
      ) : (
        <p className="task-assignee">Unassigned</p>
      )}
      {task.dueDate ? (
        <time className="task-due" dateTime={task.dueDate}>
          {task.dueLabel ?? task.dueDate}
        </time>
      ) : (
        <p className="task-due">No due date</p>
      )}
      {task.labels.length > 0 ? (
        <div className="task-labels">
          {task.labels.map((label) => (
            <span key={label} className="task-label">
              {label}
            </span>
          ))}
        </div>
      ) : null}
    </article>
  );
}
