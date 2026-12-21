// This fixture has no DOM test environment (no jsdom/happy-dom and no
// @testing-library/react in package.json — see web/test/TaskCard.test.tsx,
// which only uses `react-dom/server`). App renders hooks (`useState`/
// `useEffect`), so it cannot be exercised the "call it as a plain function"
// way DashboardControls.test.tsx uses for stateless components. Instead
// this file reuses the minimal Node/Element/Document host from
// web/test/TaskForm.test.tsx (just enough of the DOM for react-dom/client's
// host config to mount into), so `handleSearch`'s *actual* wiring is
// exercised end-to-end via a real submit event dispatched at the rendered
// SearchBar <form>, not a hand-duplicated reimplementation of the guard.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import type { Task, User } from "../src/types";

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
  private _type: string | undefined;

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

  // react-dom sets the `type` property directly on <input> host nodes
  // (rather than going through setAttribute) as part of its special-cased
  // input diffing; mirror that into `attributes.type` so querySelector's
  // `input[type="..."]` lookup (used by getSearchInput below) can find it.
  get type(): string | undefined {
    return this._type;
  }

  set type(value: string) {
    this._type = value;
    this.attributes.type = value;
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
    if (selector === "input[type=\"text\"]") {
      return findDescendant(
        this,
        (node) => node.tagName === "INPUT" && node.attributes.type === "text",
      );
    }
    return null;
  }

  querySelectorAll(selector: string): MiniElement[] {
    if (selector === "form") {
      return findDescendants(this, (node) => node.tagName === "FORM");
    }
    return [];
  }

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

function findDescendants(
  root: MiniElement,
  predicate: (node: MiniElement) => boolean,
): MiniElement[] {
  const matches: MiniElement[] = [];
  const stack = [...root.childNodes];
  while (stack.length > 0) {
    const node = stack.shift() as MiniNode;
    if (node instanceof MiniElement) {
      if (predicate(node)) {
        matches.push(node);
      }
      stack.push(...node.childNodes);
    }
  }
  return matches;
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
  globalAny.HTMLIFrameElement = class {};
  return doc;
}

const miniDocument = installMiniDom();

const baseTask: Task = {
  id: "t1",
  title: "Write release notes",
  description: "",
  status: "todo",
  assigneeId: null,
  dueDate: null,
  createdAt: "2026-01-04T09:00:00.000Z",
  labels: [],
};

const baseUser: User = {
  id: "u1",
  name: "Ada Lovelace",
  email: "ada@example.com",
  role: "admin",
};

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

async function renderApp(): Promise<{ container: MiniElement; root: Root }> {
  const container = miniDocument.createElement("div");
  const root = createRoot(container as unknown as Element);
  await act(async () => {
    root.render(<App />);
  });
  // Flush the initial listTasks()/listUsers() promise resolutions.
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  return { container, root };
}

function getSearchForm(container: MiniElement): MiniElement {
  const forms = container.querySelectorAll("form");
  // The create-task form is first, the search form is second.
  const searchForm = forms.find((form) =>
    findDescendant(form, (node) => node.tagName === "INPUT" && node.attributes.type === "text"),
  );
  if (!searchForm) {
    throw new Error("search form not found");
  }
  return searchForm;
}

function getSearchInput(container: MiniElement): MiniElement {
  const input = container.querySelector('input[type="text"]');
  if (!input) {
    throw new Error("search input not found");
  }
  return input;
}

async function submitSearch(container: MiniElement, query: string): Promise<void> {
  const input = getSearchInput(container);
  setInputValue(input, query);
  const form = getSearchForm(container);
  await act(async () => {
    form.dispatchEvent("submit");
    await Promise.resolve();
    await Promise.resolve();
  });
}

function stubFetch(
  handler: (url: string, init?: RequestInit) => { ok: boolean; json: () => Promise<unknown> },
): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => handler(url, init));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function defaultHandler(url: string) {
  if (url.includes("/tasks/search")) {
    return { ok: true, json: async () => ({ tasks: [] }) };
  }
  if (url.endsWith("/users")) {
    return { ok: true, json: async () => ({ users: [baseUser] }) };
  }
  // GET /tasks (initial load)
  return { ok: true, json: async () => ({ tasks: [{ ...baseTask, overdue: false, dueLabel: "", priorityScore: 0 }] }) };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("App handleSearch empty-query guard", () => {
  it("does not call searchTasks (GET /tasks/search) when the query is empty", async () => {
    const fetchMock = stubFetch(defaultHandler);
    const { container } = await renderApp();
    fetchMock.mockClear();

    await submitSearch(container, "");

    const searchCalls = fetchMock.mock.calls.filter((call) =>
      String(call[0]).includes("/tasks/search"),
    );
    expect(searchCalls).toHaveLength(0);
  });

  it("does not call searchTasks when the query is whitespace-only", async () => {
    const fetchMock = stubFetch(defaultHandler);
    const { container } = await renderApp();
    fetchMock.mockClear();

    await submitSearch(container, "   \t  ");

    const searchCalls = fetchMock.mock.calls.filter((call) =>
      String(call[0]).includes("/tasks/search"),
    );
    expect(searchCalls).toHaveLength(0);
  });

  it("does not set the 'Could not search tasks' error on an empty submission", async () => {
    stubFetch(defaultHandler);
    const { container } = await renderApp();

    await submitSearch(container, "");

    const html = renderCurrentHtml(container);
    expect(html).not.toContain("Could not search tasks");
  });

  it("leaves the currently displayed tasks unchanged on an empty submission (no-op)", async () => {
    stubFetch(defaultHandler);
    const { container } = await renderApp();

    const before = renderCurrentHtml(container);
    await submitSearch(container, "");
    const after = renderCurrentHtml(container);

    expect(after).toBe(before);
    expect(after).toContain("Write release notes");
  });

  it("still calls searchTasks when the query is non-empty after trimming", async () => {
    const fetchMock = stubFetch((url: string) => {
      if (url.includes("/tasks/search")) {
        return {
          ok: true,
          json: async () => ({
            tasks: [{ ...baseTask, id: "t2", title: "Found task", overdue: false, dueLabel: "" }],
          }),
        };
      }
      return defaultHandler(url);
    });
    const { container } = await renderApp();
    fetchMock.mockClear();

    await submitSearch(container, "  release  ");

    const searchCalls = fetchMock.mock.calls.filter((call) =>
      String(call[0]).includes("/tasks/search"),
    );
    expect(searchCalls).toHaveLength(1);
    expect(String(searchCalls[0][0])).toContain(encodeURIComponent("  release  "));

    const html = renderCurrentHtml(container);
    expect(html).toContain("Found task");
  });
});

/**
 * Reads back the currently rendered task titles/error text from the mini
 * DOM tree by walking text nodes, so assertions can check actual rendered
 * output rather than internal state.
 */
function renderCurrentHtml(container: MiniElement): string {
  const texts: string[] = [];
  function visit(node: MiniNode): void {
    if (node instanceof MiniText) {
      texts.push(node.textContent);
    }
    node.childNodes.forEach(visit);
  }
  visit(container);
  return texts.join("\n");
}

// Property-based test (Track D). Generated deterministically and offline,
// following the same generator-loop convention as
// web/test/labels.property.test.ts and the property suite in
// web/test/TaskForm.test.tsx (this fixture has no fast-check/hypothesis
// -style dependency installed). COMPLEMENTS the held-out checker; does not
// replace it.
//
// Feature-flag wrapping: this fixture is a standalone, offline benchmark app
// with no LaunchDarkly SDK configured (no `launchdarkly-react-client-sdk`
// dependency in web/package.json, confirmed via grep across the repo), so
// per the fail-open rule documented in README.md this property test runs
// unconditionally (new behavior enabled) rather than being gated by
// `factory-verification-first-b-f-track-d-property-based-tests`.
describe("property: App.handleSearch empty-query guard", () => {
  function gen(i: number): number {
    return (i * 2654435761) >>> 0;
  }

  const WHITESPACE_CHARS = [" ", "\t", "\n", "\r"];

  /**
   * Builds a query string for generated index `i`. Roughly half the
   * generated inputs are "blank under trim()" (built purely out of
   * whitespace, including the empty string), and the rest are non-blank
   * strings that trim() to a non-empty value.
   */
  function genQuery(i: number): { query: string; isBlank: boolean } {
    const isBlank = gen(i) % 2 === 0;
    if (isBlank) {
      const padCount = gen(i + 1) % 6; // 0..5 whitespace chars
      let raw = "";
      for (let j = 0; j < padCount; j += 1) {
        raw += WHITESPACE_CHARS[gen(i + j + 2) % WHITESPACE_CHARS.length];
      }
      return { query: raw, isBlank: true };
    }
    const leftPad = WHITESPACE_CHARS[gen(i + 3) % WHITESPACE_CHARS.length].repeat(
      gen(i + 4) % 3,
    );
    const rightPad = WHITESPACE_CHARS[gen(i + 5) % WHITESPACE_CHARS.length].repeat(
      gen(i + 6) % 3,
    );
    const word = `term${gen(i + 7) % 1000}`;
    return { query: `${leftPad}${word}${rightPad}`, isBlank: false };
  }

  it("invariant: searchTasks (GET /tasks/search) is called if and only if query.trim() is non-empty", async () => {
    let counterexample: { i: number; query: string; isBlank: boolean; calledSearch: boolean } | null =
      null;

    for (let i = 0; i < 64; i += 1) {
      const { query, isBlank } = genQuery(i);
      const fetchMock = stubFetch((url: string) => {
        if (url.includes("/tasks/search")) {
          return { ok: true, json: async () => ({ tasks: [] }) };
        }
        return defaultHandler(url);
      });
      const { container } = await renderApp();
      fetchMock.mockClear();

      await submitSearch(container, query);

      const calledSearch = fetchMock.mock.calls.some((call) =>
        String(call[0]).includes("/tasks/search"),
      );
      vi.unstubAllGlobals();

      const expectedCalled = query.trim().length > 0;
      if (calledSearch !== expectedCalled || expectedCalled === isBlank) {
        counterexample = { i, query, isBlank, calledSearch };
        break;
      }
    }

    expect(
      counterexample,
      `property failed on input: ${JSON.stringify(counterexample)}`,
    ).toBeNull();
  });

  it("invariant: an empty/whitespace-only submission never introduces the search error message", async () => {
    let counterexample: { i: number; query: string } | null = null;

    for (let i = 0; i < 64; i += 1) {
      const { query, isBlank } = genQuery(i);
      if (!isBlank) {
        continue;
      }
      stubFetch(defaultHandler);
      const { container } = await renderApp();

      await submitSearch(container, query);

      const html = renderCurrentHtml(container);
      vi.unstubAllGlobals();

      if (html.includes("Could not search tasks")) {
        counterexample = { i, query };
        break;
      }
    }

    expect(
      counterexample,
      `property failed on input: ${JSON.stringify(counterexample)}`,
    ).toBeNull();
  });
});
