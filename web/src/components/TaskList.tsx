import type { TaskCardTask } from "./TaskCard";
import { TaskCard } from "./TaskCard";

export function TaskList({ tasks }: { tasks: TaskCardTask[] }) {
  if (tasks.length === 0) {
    return <p className="task-list-empty">No tasks yet.</p>;
  }
  return (
    <div className="task-list">
      {tasks.map((task) => (
        <TaskCard key={task.id} task={task} />
      ))}
    </div>
  );
}
