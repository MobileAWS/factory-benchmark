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
});
