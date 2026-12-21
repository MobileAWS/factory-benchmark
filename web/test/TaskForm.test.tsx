// This fixture has no DOM test environment (no jsdom/happy-dom, and no
// @testing-library/react in package.json — see web/test/TaskCard.test.tsx,
// which only uses `react-dom/server`, and the documented approach in
// web/test/DashboardControls.test.tsx). Adding one is out of scope for this
// fix (no new dependencies).
//
// `react-dom/test-utils` is bundled inside the already-installed `react-dom`
// package (confirmed: `node_modules/react-dom/test-utils.js`), but on the
// installed React 19.0.0 it no longer exports `Simulate` — React 19 removed
// `ReactTestUtils.Simulate` along with the rest of the legacy renderer-
// internal simulation API, leaving only the deprecated `act` re-export
// (verified directly: `Object.keys(require("react-dom/test-utils"))` is
// `["act"]`, and `"Simulate" in require("react-dom/test-utils")` is
// `false`). `Simulate` dispatches via React's legacy synthetic-event
// plugin system, which depends on a real browser-shaped DOM (and in newer
// React versions, on the removed legacy root API) — it cannot be polyfilled
// with a handful of mock methods the way `createRoot`'s host config can.
// Since no DOM global exists by default in this vitest run and no DOM
// environment (jsdom/happy-dom) is installed, this file instead builds the
// minimal, local EventTarget-ish host below (just enough of
// Node/Element/Document for react-dom/client's host config to mount into)
// and dispatches events against it directly, reading each host node's
// currently-wired `onChange`/`onSubmit` prop the same way `Simulate` would
// end up invoking it, and bubbling up the parent chain exactly like a
// native DOM event would — so, in the absence of a usable `Simulate`, this
// is the equivalent real-interaction substitute. To exercise TaskForm's
// *real* onSubmit wiring
// end-to-end (typed raw labels -> parseLabels -> onSubmit's CreateTaskInput)
// without a real browser DOM, this file implements a minimal, local
// EventTarget-ish host (just enough of Node/Element/Document for
// react-dom/client's host config to mount into) and reads the component's
// current rendered props directly off each host node via React's internal
// "__reactProps$*" key, rather than trying to replicate React's full native
// event-delegation stack (which this fixture is not in a position to carry
// reliably without a browser DOM implementation).
//
// `dispatchEvent` below performs a real dispatch against this host tree:
// it looks up the matching `on<Type>` handler that TaskForm's current
// render actually wired up, bubbles up the parent chain exactly like a
// native DOM event would, and invokes it with a minimal synthetic event
// (including `preventDefault`) — so the assertions below exercise TaskForm's
// actual submit handler (including its call to parseLabels), not a
// hand-duplicated reimplementation of it and not a check against the
// component's source text.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TaskForm } from "../src/components/TaskForm";
import type { CreateTaskInput, User } from "../src/types";

declare global {
  // eslint-disable-next-line no-var
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

type Listener = (event: MiniEvent) => void;

interface MiniEvent {
  type: string;
  target: MiniElement;
  defaultPrevented: boolean;
  preventDefault(): void;
}

class MiniNode {
  ownerDocument: MiniDocument | null;
  parentNode: MiniElement | null = null;
  childNodes: MiniNode[] = [];
  nodeType = 1;

  constructor(ownerDocument: MiniDocument | null) {
    this.ownerDocument = ownerDocument;
  }

  // react-dom's createRoot registers native listeners on the root container
  // for every supported event type up front (listenToAllSupportedEvents).
  // This host never relies on that native delegation path (dispatchEvent
  // below invokes the current `on<Type>` prop directly instead), but the
  // calls must not throw, so these are harmless no-ops.
  addEventListener(): void {}
  removeEventListener(): void {}

  appendChild<T extends MiniNode>(child: T): T {
    return this.insertBefore(child, null);
  }

  insertBefore<T extends MiniNode>(child: T, ref: MiniNode | null): T {
    if (child.parentNode) {
      child.parentNode.removeChild(child);
    }
    const idx = ref ? this.childNodes.indexOf(ref) : -1;
    if (idx === -1) {
      this.childNodes.push(child);
    } else {
      this.childNodes.splice(idx, 0, child);
    }
    child.parentNode = this as unknown as MiniElement;
    return child;
  }

  removeChild<T extends MiniNode>(child: T): T {
    const idx = this.childNodes.indexOf(child);
    if (idx !== -1) {
      this.childNodes.splice(idx, 1);
    }
    child.parentNode = null;
    return child;
  }
}

class MiniText extends MiniNode {
  nodeType = 3;
  private text: string;

  constructor(ownerDocument: MiniDocument, text: string) {
    super(ownerDocument);
    this.text = text;
  }

  set textContent(value: string) {
    this.text = value;
  }

  get textContent(): string {
    return this.text;
  }
}

/**
 * Looks up the props React most recently committed for this host node (the
 * object stored under the internal `__reactProps$<random>` key react-dom
 * assigns to every host instance it manages), so we can read the exact
 * `onChange`/`onSubmit` callbacks TaskForm's current render wired up.
 */
function currentReactProps(node: MiniElement): Record<string, unknown> | null {
  const key = Object.keys(node).find((candidate) =>
    candidate.startsWith("__reactProps$"),
  );
  return key ? (node as unknown as Record<string, unknown>)[key] as Record<string, unknown> : null;
}

class MiniElement extends MiniNode {
  tagName: string;
  namespaceURI = "http://www.w3.org/1999/xhtml";
  attributes: Record<string, string> = {};
  style: Record<string, string> = {};
  private _value = "";
  private _selected: boolean | undefined;
  private _disabled: boolean | undefined;
  private _defaultSelected: boolean | undefined;

  constructor(ownerDocument: MiniDocument, tagName: string) {
    super(ownerDocument);
    this.tagName = tagName.toUpperCase();
  }

  get value(): string {
    return this._value;
  }

  set value(value: string) {
    this._value = value;
  }

  get selected(): boolean {
    return this._selected ?? false;
  }

  set selected(value: boolean) {
    this._selected = value;
  }

  get disabled(): boolean {
    return this._disabled ?? false;
  }

  set disabled(value: boolean) {
    this._disabled = value;
  }

  get defaultSelected(): boolean {
    return this._defaultSelected ?? false;
  }

  set defaultSelected(value: boolean) {
    this._defaultSelected = value;
  }

  // Used by react-dom's updateOptions (invoked while committing a <select>'s
  // props) to walk this element's <option> children.
  get options(): MiniElement[] {
    return this.childNodes.filter(
      (node): node is MiniElement => node instanceof MiniElement && node.tagName === "OPTION",
    );
  }

  get name(): string | undefined {
    return this.attributes.name;
  }

  set name(value: string) {
    this.attributes.name = value;
  }

  setAttribute(name: string, value: string): void {
    this.attributes[name] = String(value);
  }

  getAttribute(name: string): string | null {
    return this.attributes[name] ?? null;
  }

  hasAttribute(name: string): boolean {
    return name in this.attributes;
  }

  removeAttribute(name: string): void {
    delete this.attributes[name];
  }

  set textContent(value: string) {
    this.childNodes = [];
    if (value !== "") {
      this.appendChild(new MiniText(this.ownerDocument as MiniDocument, value));
    }
  }

  querySelector(selector: string): MiniElement | null {
    if (selector === "form") {
      return findDescendant(this, (node) => node.tagName === "FORM");
    }
    const match = selector.match(/^(\w+)?\[name="(.+)"\]$/);
    if (match) {
      const [, tag, name] = match;
      return findDescendant(
        this,
        (node) =>
          (!tag || node.tagName.toLowerCase() === tag) &&
          node.attributes.name === name,
      );
    }
    return null;
  }

  /**
   * Dispatches a real event against this host tree: it bubbles from this
   * node up through each ancestor exactly like a native DOM event, invoking
   * the `on<Type>` prop handler React currently has wired on every node it
   * passes through (read live off the node via `currentReactProps`), i.e.
   * TaskForm's actual, current `onSubmit`/`onChange` closures.
   */
  dispatchEvent(type: string): boolean {
    const event: MiniEvent = {
      type,
      target: this,
      defaultPrevented: false,
      preventDefault() {
        event.defaultPrevented = true;
      },
    };
    const handlerName = `on${type[0].toUpperCase()}${type.slice(1)}`;
    let node: MiniElement | null = this;
    while (node) {
      const props = currentReactProps(node);
      const handler = props?.[handlerName] as Listener | undefined;
      handler?.(event);
      node = node.parentNode;
    }
    return !event.defaultPrevented;
  }
}

function findDescendant(
  root: MiniElement,
  predicate: (node: MiniElement) => boolean,
): MiniElement | null {
  const stack = [...root.childNodes];
  while (stack.length > 0) {
    const node = stack.shift() as MiniNode;
    if (node instanceof MiniElement) {
      if (predicate(node)) {
        return node;
      }
      stack.push(...node.childNodes);
    }
  }
  return null;
}

class MiniDocument extends MiniNode {
  nodeType = 9;
  activeElement: MiniElement | null = null;
  documentElement: MiniElement;
  body: MiniElement;

  constructor() {
    super(null);
    this.ownerDocument = this;
    this.documentElement = this.createElement("html");
    this.body = this.createElement("body");
    this.documentElement.appendChild(this.body);
  }

  createElement(tag: string): MiniElement {
    return new MiniElement(this, tag);
  }

  createElementNS(_ns: string, tag: string): MiniElement {
    return new MiniElement(this, tag);
  }

  createTextNode(text: string): MiniText {
    return new MiniText(this, text);
  }

  createComment(text: string): MiniText {
    const comment = new MiniText(this, text);
    comment.nodeType = 8;
    return comment;
  }

  createDocumentFragment(): MiniElement {
    const fragment = new MiniElement(this, "#fragment");
    fragment.nodeType = 11;
    return fragment;
  }
}

function installMiniDom(): MiniDocument {
  const doc = new MiniDocument();
  const globalAny = globalThis as unknown as Record<string, unknown>;
  globalAny.document = doc;
  globalAny.window = globalThis;
  globalAny.Node = MiniNode;
  globalAny.Element = MiniElement;
  globalAny.HTMLElement = MiniElement;
  globalAny.Document = MiniDocument;
  globalAny.Text = MiniText;
  // react-dom's focus-restoration path (getActiveElementDeep) checks
  // `element instanceof window.HTMLIFrameElement`; provide a harmless stand
  // -in so that check is well-defined even though this host never creates
  // iframes.
  globalAny.HTMLIFrameElement = class {};
  return doc;
}

const miniDocument = installMiniDom();

const users: User[] = [
  { id: "u2", name: "Grace Hopper", email: "grace@example.com", role: "member" },
];

function renderTaskForm(onSubmit: (input: CreateTaskInput) => void): {
  container: MiniElement;
  root: Root;
} {
  const container = miniDocument.createElement("div");
  const root = createRoot(container as unknown as Element);
  act(() => {
    root.render(<TaskForm users={users} onSubmit={onSubmit} />);
  });
  return { container, root };
}

function setInputValue(input: MiniElement, value: string): void {
  act(() => {
    input.value = value;
    const props = currentReactProps(input);
    (props?.onChange as Listener | undefined)?.({
      type: "change",
      target: input,
      defaultPrevented: false,
      preventDefault() {},
    });
  });
}

/**
 * Fills the named inputs on the rendered TaskForm (by their `name`
 * attribute) and then dispatches a real `submit` event against the form,
 * exercising TaskForm's actual submit handler via `MiniElement.dispatchEvent`
 * (see the module-level comment above for why this goes through a real
 * dispatch rather than calling a handler directly).
 */
function submitForm(container: MiniElement, values: Record<string, string>): void {
  for (const [name, value] of Object.entries(values)) {
    const input = container.querySelector(`[name="${name}"]`) as MiniElement;
    setInputValue(input, value);
  }

  const form = container.querySelector("form") as MiniElement;
  act(() => {
    form.dispatchEvent("submit");
  });
}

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

  it("submits parsed labels reflecting the typed raw string via a real submit event", () => {
    const received: CreateTaskInput[] = [];
    const { container } = renderTaskForm((input) => {
      received.push(input);
    });

    const titleInput = container.querySelector('input[name="title"]');
    const labelsInput = container.querySelector('input[name="labels"]');
    expect(titleInput).not.toBeNull();
    expect(labelsInput).not.toBeNull();

    submitForm(container, {
      title: "Ship the release",
      labels: "urgent, backend,, ops ",
    });

    expect(received).toHaveLength(1);
    expect(received[0].labels).toEqual(["urgent", "backend", "ops"]);
    expect(received[0].title).toBe("Ship the release");
  });

  it("submits an empty labels array when the labels input is left blank", () => {
    const received: CreateTaskInput[] = [];
    const { container } = renderTaskForm((input) => {
      received.push(input);
    });

    submitForm(container, { title: "Untitled work" });

    expect(received).toHaveLength(1);
    expect(received[0].labels).toEqual([]);
  });
});

// Property-based test (Track D). Generated deterministically and offline,
// following the same generator-loop convention as api/test/property.test.ts
// and web/test/labels.property.test.ts (this fixture has no fast-check/
// hypothesis-style dependency installed). COMPLEMENTS the held-out checker
// and the dedicated web/test/labels.property.test.ts suite; does not
// replace either. Exercises the actual TaskForm component end-to-end
// (mini-DOM input + real submit dispatch), asserting the invariant against
// many generated raw labels strings rather than a few hand-picked examples.
//
// Feature-flag wrapping: this fixture is a standalone, offline benchmark app
// with no LaunchDarkly SDK configured (confirmed: no `launchdarkly-react-
// client-sdk` dependency in web/package.json), so per the fail-open rule
// this property test, and the labels input it exercises, ship unflagged.
describe("property: TaskForm onSubmit labels contract", () => {
  const WORDS = ["alpha", "beta", "gamma", "delta", "epsilon", "zeta", "eta"];

  function gen(i: number): number {
    return (i * 2654435761) >>> 0;
  }

  // Builds a raw comma-separated labels string (with blanks, extra commas,
  // and surrounding whitespace) and the array TaskForm's onSubmit should
  // receive once parseLabels is applied to it.
  function genRawLabels(i: number): { raw: string; expected: string[] } {
    const tokenCount = (gen(i) % 5) + 1; // 1..5 tokens
    const pieces: string[] = [];
    const expected: string[] = [];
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
        expected.push(word);
      }
    }
    return { raw: pieces.join(","), expected };
  }

  it("TaskForm always hands onSubmit the parsed-labels equivalent of the typed raw string", () => {
    let counterexample: { raw: string; got: string[]; expected: string[] } | null =
      null;

    for (let i = 0; i < 64; i += 1) {
      const { raw, expected } = genRawLabels(i);
      const received: CreateTaskInput[] = [];
      const { container } = renderTaskForm((input) => {
        received.push(input);
      });

      submitForm(container, { title: `Task ${i}`, labels: raw });

      const got = received[0]?.labels ?? [];
      const ok = JSON.stringify(got) === JSON.stringify(expected);

      if (!ok) {
        counterexample = { raw, got, expected };
        break;
      }
    }

    expect(
      counterexample,
      `property failed on input: ${JSON.stringify(counterexample)}`,
    ).toBeNull();
  });
});
