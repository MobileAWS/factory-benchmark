import { useEffect, useState } from "react";
import { createTask, listTasks, listUsers } from "./api";
import { TaskForm } from "./components/TaskForm";
import { TaskList } from "./components/TaskList";
import type { CreateTaskInput, Task, User } from "./types";

export function App() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listTasks()
      .then(setTasks)
      .catch(() => setError("Could not load tasks"));
    listUsers()
      .then(setUsers)
      .catch(() => setError("Could not load users"));
  }, []);

  async function handleCreate(input: CreateTaskInput): Promise<void> {
    try {
      const task = await createTask(input);
      setTasks((current) => [...current, task]);
    } catch {
      setError("Could not create task");
    }
  }

  return (
    <main className="app">
      <h1>Team tasks</h1>
      {error ? <p className="app-error">{error}</p> : null}
      <section>
        <h2>New task</h2>
        <TaskForm
          users={users}
          onSubmit={(input) => {
            void handleCreate(input);
          }}
        />
      </section>
      <section>
        <h2>Tasks</h2>
        <TaskList tasks={tasks} />
      </section>
    </main>
  );
}