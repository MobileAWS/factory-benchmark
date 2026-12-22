import { useEffect, useState } from "react";
import { createTask, listTasks, listUsers, searchTasks } from "./api";
import {
  DashboardControls,
  type SortOption,
  type StatusFilter,
} from "./components/DashboardControls";
import { SearchBar } from "./components/SearchBar";
import type { TaskCardTask } from "./components/TaskCard";
import { TaskForm } from "./components/TaskForm";
import { TaskList } from "./components/TaskList";
import type { CreateTaskInput, User } from "./types";

function toListTasksOptions(status: StatusFilter, sort: SortOption) {
  return {
    status: status === "all" ? undefined : status,
    sort: sort === "newest" ? undefined : sort,
  };
}

export function App() {
  const [tasks, setTasks] = useState<TaskCardTask[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<StatusFilter>("all");
  const [sort, setSort] = useState<SortOption>("newest");

  useEffect(() => {
    listTasks(toListTasksOptions(status, sort))
      .then(setTasks)
      .catch(() => setError("Could not load tasks"));
  }, [status, sort]);

  useEffect(() => {
    listUsers()
      .then(setUsers)
      .catch(() => setError("Could not load users"));
  }, []);

  async function handleCreate(input: CreateTaskInput): Promise<void> {
    try {
      await createTask(input);
      const refreshed = await listTasks(toListTasksOptions(status, sort));
      setTasks(refreshed);
    } catch {
      setError("Could not create task");
    }
  }

  async function handleSearch(query: string): Promise<void> {
    if (query.trim().length === 0) {
      // Empty/whitespace-only submissions are a no-op: skip the API call
      // entirely rather than hitting GET /tasks/search?q= (which 400s with
      // "q is required") and surfacing a spurious "Could not search tasks"
      // error. The currently displayed tasks are left as-is.
      return;
    }
    try {
      const results = await searchTasks(query);
      setTasks(results);
    } catch {
      setError("Could not search tasks");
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
        <DashboardControls
          status={status}
          sort={sort}
          onStatusChange={setStatus}
          onSortChange={setSort}
        />
        <SearchBar
          onSearch={(query) => {
            void handleSearch(query);
          }}
        />
        <TaskList tasks={tasks} />
      </section>
    </main>
  );
}
