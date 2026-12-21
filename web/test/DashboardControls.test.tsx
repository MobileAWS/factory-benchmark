import { renderToStaticMarkup } from "react-dom/server";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { DashboardControls } from "../src/components/DashboardControls";

/**
 * This fixture has no DOM test environment (no jsdom/happy-dom and no
 * @testing-library/react in package.json — see web/test/TaskCard.test.tsx,
 * which only uses `react-dom/server`). To exercise callback firing without
 * introducing a new test dependency, we call the component as a plain
 * function (components are just functions returning element trees) and walk
 * the returned React element tree to find the rendered <select> elements,
 * then invoke their `onChange` prop directly with a minimal synthetic event.
 */
function findByTagName(element: unknown, tagName: string): ReactElement[] {
  const matches: ReactElement[] = [];
  function visit(node: unknown): void {
    if (node === null || node === undefined || typeof node !== "object") {
      return;
    }
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    const el = node as ReactElement & { type?: unknown; props?: { children?: unknown } };
    // Function components (e.g. the top-level <DashboardControls />) have no
    // DOM representation of their own; call them to get their rendered
    // output and recurse into that instead.
    if (typeof el.type === "function") {
      visit((el.type as (props: unknown) => unknown)(el.props));
      return;
    }
    if (el.type === tagName) {
      matches.push(el as ReactElement);
    }
    if (el.props && "children" in el.props) {
      visit(el.props.children);
    }
  }
  visit(element);
  return matches;
}

function fireChange(select: ReactElement, value: string): void {
  const props = select.props as { onChange?: (event: { target: { value: string } }) => void };
  props.onChange?.({ target: { value } });
}

describe("DashboardControls", () => {
  it("renders the status filter options (All/To do/In progress/Done)", () => {
    const html = renderToStaticMarkup(
      <DashboardControls
        status="all"
        sort="newest"
        onStatusChange={() => {}}
        onSortChange={() => {}}
      />,
    );
    expect(html).toContain("All");
    expect(html).toContain("To do");
    expect(html).toContain("In progress");
    expect(html).toContain("Done");
  });

  it("renders the sort options (Newest/Priority/Due date)", () => {
    const html = renderToStaticMarkup(
      <DashboardControls
        status="all"
        sort="newest"
        onStatusChange={() => {}}
        onSortChange={() => {}}
      />,
    );
    expect(html).toContain("Newest");
    expect(html).toContain("Priority");
    expect(html).toContain("Due date");
  });

  it("reflects the current status and sort as selected values", () => {
    const html = renderToStaticMarkup(
      <DashboardControls
        status="done"
        sort="priority"
        onStatusChange={() => {}}
        onSortChange={() => {}}
      />,
    );
    expect(html).toContain('value="done"');
    expect(html).toContain('value="priority"');
  });

  it("fires onStatusChange with the selected status", () => {
    const onStatusChange = vi.fn();
    const element = (
      <DashboardControls
        status="all"
        sort="newest"
        onStatusChange={onStatusChange}
        onSortChange={() => {}}
      />
    );
    const [statusSelect] = findByTagName(element, "select");
    fireChange(statusSelect, "in_progress");
    expect(onStatusChange).toHaveBeenCalledWith("in_progress");
  });

  it("fires onSortChange with the selected sort", () => {
    const onSortChange = vi.fn();
    const element = (
      <DashboardControls
        status="all"
        sort="newest"
        onStatusChange={() => {}}
        onSortChange={onSortChange}
      />
    );
    const [, sortSelect] = findByTagName(element, "select");
    fireChange(sortSelect, "dueDate");
    expect(onSortChange).toHaveBeenCalledWith("dueDate");
  });

  it("does not cross-fire: changing status never calls onSortChange", () => {
    const onStatusChange = vi.fn();
    const onSortChange = vi.fn();
    const element = (
      <DashboardControls
        status="all"
        sort="newest"
        onStatusChange={onStatusChange}
        onSortChange={onSortChange}
      />
    );
    const [statusSelect] = findByTagName(element, "select");
    fireChange(statusSelect, "todo");
    expect(onStatusChange).toHaveBeenCalledWith("todo");
    expect(onSortChange).not.toHaveBeenCalled();
  });
});

// Property-based tests (Track D). Generated deterministically and offline.
// COMPLEMENTS the held-out checker; does not replace it.
//
// Feature-flag wrapping: this fixture is a standalone, offline benchmark app
// with no LaunchDarkly SDK configured anywhere in the repository (see
// README.md), so per the fail-open rule these property tests exercise the
// new DashboardControls callbacks unconditionally rather than being gated by
// `factory-verification-first-b-f-track-d-property-based-tests`.
describe("property: DashboardControls callback invariants", () => {
  function gen(i: number): number {
    return (i * 2654435761) >>> 0;
  }

  const STATUS_VALUES = ["all", "todo", "in_progress", "done"] as const;
  const SORT_VALUES = ["newest", "priority", "dueDate"] as const;

  it("changing the status select always calls onStatusChange exactly once with the chosen value, and never calls onSortChange, for many generated status/sort/target combinations", () => {
    let counterexample: number | null = null;
    for (let seed = 0; seed < 64; seed += 1) {
      const status = STATUS_VALUES[gen(seed) % STATUS_VALUES.length];
      const sort = SORT_VALUES[gen(seed + 7) % SORT_VALUES.length];
      const target = STATUS_VALUES[gen(seed + 41) % STATUS_VALUES.length];

      const onStatusChange = vi.fn();
      const onSortChange = vi.fn();
      const element = (
        <DashboardControls
          status={status}
          sort={sort}
          onStatusChange={onStatusChange}
          onSortChange={onSortChange}
        />
      );
      const [statusSelect] = findByTagName(element, "select");
      fireChange(statusSelect, target);

      const calledOnce = onStatusChange.mock.calls.length === 1;
      const calledWithTarget =
        calledOnce && onStatusChange.mock.calls[0][0] === target;
      const sortUntouched = onSortChange.mock.calls.length === 0;

      if (!calledOnce || !calledWithTarget || !sortUntouched) {
        counterexample = seed;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("changing the sort select always calls onSortChange exactly once with the chosen value, and never calls onStatusChange, for many generated status/sort/target combinations", () => {
    let counterexample: number | null = null;
    for (let seed = 0; seed < 64; seed += 1) {
      const status = STATUS_VALUES[gen(seed + 5) % STATUS_VALUES.length];
      const sort = SORT_VALUES[gen(seed + 13) % SORT_VALUES.length];
      const target = SORT_VALUES[gen(seed + 53) % SORT_VALUES.length];

      const onStatusChange = vi.fn();
      const onSortChange = vi.fn();
      const element = (
        <DashboardControls
          status={status}
          sort={sort}
          onStatusChange={onStatusChange}
          onSortChange={onSortChange}
        />
      );
      const [, sortSelect] = findByTagName(element, "select");
      fireChange(sortSelect, target);

      const calledOnce = onSortChange.mock.calls.length === 1;
      const calledWithTarget =
        calledOnce && onSortChange.mock.calls[0][0] === target;
      const statusUntouched = onStatusChange.mock.calls.length === 0;

      if (!calledOnce || !calledWithTarget || !statusUntouched) {
        counterexample = seed;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("rendering is idempotent: rendering the same props twice produces the same static markup, for many generated status/sort combinations", () => {
    let counterexample: number | null = null;
    for (let seed = 0; seed < 32; seed += 1) {
      const status = STATUS_VALUES[gen(seed) % STATUS_VALUES.length];
      const sort = SORT_VALUES[gen(seed + 19) % SORT_VALUES.length];

      const htmlA = renderToStaticMarkup(
        <DashboardControls
          status={status}
          sort={sort}
          onStatusChange={() => {}}
          onSortChange={() => {}}
        />,
      );
      const htmlB = renderToStaticMarkup(
        <DashboardControls
          status={status}
          sort={sort}
          onStatusChange={() => {}}
          onSortChange={() => {}}
        />,
      );

      if (htmlA !== htmlB) {
        counterexample = seed;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });
});
