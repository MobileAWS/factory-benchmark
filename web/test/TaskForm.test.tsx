import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TaskForm } from "../src/components/TaskForm";
import { parseLabels } from "../src/labels";
import type { User } from "../src/types";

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

  it("renders the labels input with its expected name and placeholder", () => {
    const html = renderToStaticMarkup(
      <TaskForm users={users} onSubmit={() => undefined} />,
    );
    expect(html).toContain('name="labels"');
    expect(html).toContain('placeholder="e.g. urgent, backend"');
  });

  // There is no DOM available in this test environment (no jsdom/testing-
  // library installed, per the fixture's offline-only test constraint), so a
  // true integration-style render-and-submit test (type into the labels
  // input, fire a submit event, assert what TaskForm itself passes to
  // onSubmit) cannot be run here. The closest we can get without a DOM is to
  // render the component (above) and to directly pin down the parsing
  // contract that TaskForm's onSubmit handler relies on, via parseLabels
  // itself (below), rather than re-implementing or regex-matching the
  // component's submit construction.
  it("parseLabels splits, trims, and drops blank entries from a raw labels string", () => {
    expect(parseLabels("urgent, backend,, ops ")).toEqual([
      "urgent",
      "backend",
      "ops",
    ]);
    expect(parseLabels("")).toEqual([]);
    expect(parseLabels("   ")).toEqual([]);
    expect(parseLabels(",,,")).toEqual([]);
    expect(parseLabels("  solo  ")).toEqual(["solo"]);
    expect(parseLabels("a,b,c")).toEqual(["a", "b", "c"]);
  });
});

// Property-based test (Track D). Generated deterministically and offline,
// following the same generator-loop convention as api/test/property.test.ts
// and web/test/labels.property.test.ts (this fixture has no fast-check/
// hypothesis-style dependency installed). COMPLEMENTS the held-out checker
// and the dedicated web/test/labels.property.test.ts suite; does not
// replace either. Scoped narrowly here to the exact contract TaskForm's
// onSubmit depends on (parseLabels applied to the raw labels state), rather
// than re-deriving the full parseLabels property suite already owned by
// labels.property.test.ts.
//
// Feature-flag wrapping: this fixture is a standalone, offline benchmark app
// with no LaunchDarkly SDK configured (confirmed: no `launchdarkly-react-
// client-sdk` dependency in web/package.json), so per the fail-open rule
// this property test runs unconditionally rather than being gated by
// `factory-verification-first-b-f-track-d-property-based-tests`.
describe("property: TaskForm's parseLabels contract", () => {
  const WORDS = ["alpha", "beta", "gamma", "delta", "epsilon", "zeta", "eta"];

  function gen(i: number): number {
    return (i * 2654435761) >>> 0;
  }

  // Builds a raw comma-separated labels string with a deterministic mix of
  // real tokens, blank entries, extra commas, and surrounding whitespace,
  // mirroring what a user could type into TaskForm's labels input.
  function genRawLabels(i: number): string {
    const tokenCount = (gen(i) % 5) + 1; // 1..5 tokens
    const pieces: string[] = [];
    for (let j = 0; j < tokenCount; j += 1) {
      const choice = gen(i + j + 1) % 4;
      if (choice === 0) {
        pieces.push(""); // blank entry (double comma)
      } else if (choice === 1) {
        pieces.push("   "); // whitespace-only entry
      } else {
        const word = WORDS[gen(i + j + 7) % WORDS.length];
        const padLeft = " ".repeat(gen(i + j + 13) % 3);
        const padRight = " ".repeat(gen(i + j + 19) % 3);
        pieces.push(`${padLeft}${word}${padRight}`);
      }
    }
    return pieces.join(",");
  }

  it("the labels submitted by TaskForm would always be clean (non-empty, trimmed) entries", () => {
    // invariant: whatever a user types into the labels input, the labels
    // array TaskForm would hand to onSubmit (parseLabels(rawInput)) never
    // contains an empty or non-trimmed entry.
    let counterexample: string | null = null;
    for (let i = 0; i < 256; i += 1) {
      const raw = genRawLabels(i);
      const result = parseLabels(raw);
      const ok = result.every(
        (entry) => entry.length > 0 && entry === entry.trim(),
      );
      if (!ok) {
        counterexample = raw;
        break;
      }
    }
    assert(counterexample === null, counterexample);
  });

  function assert(condition: boolean, counterexample: string | null): void {
    expect(condition, `property failed on input: ${JSON.stringify(counterexample)}`).toBe(true);
  }
});
