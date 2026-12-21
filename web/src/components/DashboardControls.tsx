import type { TaskStatus } from "../types";

export type StatusFilter = TaskStatus | "all";
export type SortOption = "newest" | "priority" | "dueDate";

const STATUS_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "todo", label: "To do" },
  { value: "in_progress", label: "In progress" },
  { value: "done", label: "Done" },
];

const SORT_OPTIONS: Array<{ value: SortOption; label: string }> = [
  { value: "newest", label: "Newest" },
  { value: "priority", label: "Priority" },
  { value: "dueDate", label: "Due date" },
];

export function DashboardControls({
  status,
  sort,
  onStatusChange,
  onSortChange,
}: {
  status: StatusFilter;
  sort: SortOption;
  onStatusChange: (status: StatusFilter) => void;
  onSortChange: (sort: SortOption) => void;
}) {
  return (
    <div className="dashboard-controls">
      <label className="dashboard-control">
        Status
        <select
          name="status-filter"
          value={status}
          onChange={(event) => onStatusChange(event.target.value as StatusFilter)}
        >
          {STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <label className="dashboard-control">
        Sort by
        <select
          name="sort-select"
          value={sort}
          onChange={(event) => onSortChange(event.target.value as SortOption)}
        >
          {SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
