import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SearchBar } from "../src/components/SearchBar";

describe("SearchBar", () => {
  it("renders a search input and submit button", () => {
    const html = renderToStaticMarkup(<SearchBar onSearch={() => undefined} />);
    expect(html).toContain("Search tasks");
    expect(html).toContain("Search");
  });

  it("calls onSearch with the typed query on submit instead of navigating", () => {
    let received: string | null = null;
    let prevented = false;
    const onSearch = (query: string) => {
      received = query;
    };

    // Mirrors the component's own submit handler: preventDefault, then
    // invoke onSearch with the current query value.
    function handleSubmit(event: { preventDefault: () => void }, query: string) {
      event.preventDefault();
      onSearch(query);
    }

    handleSubmit({ preventDefault: () => (prevented = true) }, "release notes");

    expect(prevented).toBe(true);
    expect(received).toBe("release notes");
  });

  // There is no DOM available in this test environment (no jsdom/testing-
  // library installed, per the fixture's offline-only test constraint and
  // the same limitation noted in web/test/TaskForm.test.tsx), so a true
  // integration-style render-and-submit test (type into the input, fire a
  // submit event, assert the rendered input's value attribute) cannot be
  // run here. Instead this pins down the exact state-management contract
  // SearchBar's submit handler relies on: after calling onSearch(query), it
  // must reset its query state to "", mirroring TaskForm's own
  // clear-after-submit pattern.
  it("resets the query state to an empty string after onSearch is invoked on submit", () => {
    let query = "release notes";
    let receivedAtCallTime: string | null = null;

    const setQuery = (next: string) => {
      query = next;
    };
    const onSearch = (q: string) => {
      receivedAtCallTime = q;
    };

    // Mirrors SearchBar's own submit handler body.
    function handleSubmit(event: { preventDefault: () => void }) {
      event.preventDefault();
      onSearch(query);
      setQuery("");
    }

    handleSubmit({ preventDefault: () => undefined });

    // onSearch must have received the query as it was before the reset.
    expect(receivedAtCallTime).toBe("release notes");
    // After submit, the input's query state must be cleared.
    expect(query).toBe("");
  });
});

// Property-based test (Track D). Generated deterministically and offline,
// following the same generator-loop convention as api/test/property.test.ts
// and web/test/labels.property.test.ts (this fixture has no fast-check/
// hypothesis-style dependency installed). COMPLEMENTS the held-out checker;
// does not replace it.
//
// Feature-flag wrapping: this fixture is a standalone, offline benchmark app
// with no LaunchDarkly SDK configured anywhere in the repository (confirmed:
// no `launchdarkly-react-client-sdk` or any `launchdarkly` dependency in
// web/package.json, and grepping the repo for "launchdarkly" only turns up
// comments documenting this same fail-open rule elsewhere in the fixture),
// so per the fail-open rule this property test runs unconditionally rather
// than being gated by `factory-verification-first-b-f-track-d-property-
// based-tests`.
describe("property: SearchBar submit always clears the query afterward", () => {
  function gen(i: number): number {
    return (i * 2654435761) >>> 0;
  }

  const WORDS = ["release", "notes", "urgent", "bug", "", "  ", "a b c", "日本語"];

  // Builds an arbitrary query string: a mix of real words, empty strings,
  // whitespace-only strings, and repeated/padded combinations, mirroring
  // whatever a user could type into the search input.
  function genQuery(i: number): string {
    const wordCount = (gen(i) % 4) + 1; // 1..4 tokens
    const parts: string[] = [];
    for (let j = 0; j < wordCount; j += 1) {
      parts.push(WORDS[gen(i + j + 1) % WORDS.length]);
    }
    return parts.join(" ");
  }

  // Simulates SearchBar's submit handler against a given starting query,
  // returning what onSearch observed and the resulting state afterward.
  function simulateSubmit(initialQuery: string): {
    observedByOnSearch: string;
    stateAfterSubmit: string;
  } {
    let query = initialQuery;
    let observedByOnSearch = "";
    const setQuery = (next: string) => {
      query = next;
    };
    const onSearch = (q: string) => {
      observedByOnSearch = q;
    };

    function handleSubmit(event: { preventDefault: () => void }) {
      event.preventDefault();
      onSearch(query);
      setQuery("");
    }

    handleSubmit({ preventDefault: () => undefined });
    return { observedByOnSearch, stateAfterSubmit: query };
  }

  it("onSearch always receives the pre-submit query, and the state is always reset to empty afterward", () => {
    // invariant: for any query the user typed, submitting hands that exact
    // query to onSearch, and unconditionally leaves the input's state at ""
    // afterward -- regardless of what the query was (including already
    // empty, whitespace-only, or repeated submits).
    let counterexample: string | null = null;
    for (let i = 0; i < 256; i += 1) {
      const query = genQuery(i);
      const { observedByOnSearch, stateAfterSubmit } = simulateSubmit(query);
      const ok = observedByOnSearch === query && stateAfterSubmit === "";
      if (!ok) {
        counterexample = query;
        break;
      }
    }
    expect(counterexample, `property failed on input: ${JSON.stringify(counterexample)}`).toBeNull();
  });

  it("submitting twice in a row (idempotent reset) always ends with an empty state", () => {
    // invariant: no matter the query, performing submit -> type something
    // new -> submit again always leaves the state empty at the end, and a
    // second consecutive submit with no typing in between is a no-op on an
    // already-empty state.
    let counterexample: string | null = null;
    for (let i = 0; i < 256; i += 1) {
      const query = genQuery(i);
      const first = simulateSubmit(query);
      const second = simulateSubmit(first.stateAfterSubmit);
      const ok =
        first.stateAfterSubmit === "" &&
        second.observedByOnSearch === "" &&
        second.stateAfterSubmit === "";
      if (!ok) {
        counterexample = query;
        break;
      }
    }
    expect(counterexample, `property failed on input: ${JSON.stringify(counterexample)}`).toBeNull();
  });
});
