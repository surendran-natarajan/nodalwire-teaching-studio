import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { useEffect, useState, type ComponentProps } from "react";
import { App } from "../src/App.tsx";
import { applyTheme, nextTheme, type Theme } from "../src/config/theme.ts";
import { makeLesson } from "./fixtures.ts";

beforeAll(() => {
  // jsdom has no ResizeObserver or Fullscreen API; provide minimal stand-ins.
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  let fsElement: Element | null = null;
  Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => fsElement });
  document.documentElement.requestFullscreen = vi.fn(async () => {
    fsElement = document.documentElement;
    document.dispatchEvent(new Event("fullscreenchange"));
  });
  document.exitFullscreen = vi.fn(async () => {
    fsElement = null;
    document.dispatchEvent(new Event("fullscreenchange"));
  });
});

/** App with the theme state that Root normally provides. */
function ThemedApp(props: Omit<ComponentProps<typeof App>, "theme" | "onToggleTheme">) {
  const [theme, setTheme] = useState<Theme>("dark");
  useEffect(() => applyTheme(theme), [theme]);
  return <App {...props} theme={theme} onToggleTheme={() => setTheme(nextTheme)} />;
}

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const press = (key: string) => fireEvent.keyDown(window, { key });
const pressAsync = (key: string) => act(async () => void press(key));
// The stage is visibility:hidden in jsdom (zero-size layout), so query the DOM directly.
const heading = () => screen.getByTestId("step-view").querySelector("h2")?.textContent;
const status = () => screen.getByTestId("position-status").textContent;

describe("App vertical slice", () => {
  it("starts at the first step of the first topic", () => {
    render(<ThemedApp lesson={makeLesson()} />);
    expect(heading()).toBe("Content a1");
    expect(status()).toBe("Topic 1/3 · Step 1/3");
  });

  it("navigates steps with left/right and topics with up/down", () => {
    render(<ThemedApp lesson={makeLesson()} />);
    press("ArrowRight");
    press("ArrowRight");
    expect(heading()).toBe("Content a3");
    press("ArrowLeft");
    expect(heading()).toBe("Content a2");
    press("ArrowDown");
    expect(heading()).toBe("Content b1");
    press("ArrowRight");
    press("ArrowUp");
    expect(heading()).toBe("Content a1");
  });

  it("ignores auto-repeat key events", () => {
    render(<ThemedApp lesson={makeLesson()} />);
    fireEvent.keyDown(window, { key: "ArrowRight", repeat: true });
    expect(heading()).toBe("Content a1");
  });

  it("toggles the sidebar with S and navigates by clicking a topic", () => {
    render(<ThemedApp lesson={makeLesson()} />);
    expect(screen.getByTestId("sidebar")).toBeTruthy();
    press("ArrowRight");
    fireEvent.click(screen.getByRole("button", { name: /Topic C/ }));
    expect(heading()).toBe("Content c1");
    expect(screen.getByRole("button", { name: /Topic C/ }).getAttribute("aria-current")).toBe("true");
    press("s");
    expect(screen.queryByTestId("sidebar")).toBeNull();
    press("S");
    expect(screen.getByTestId("sidebar")).toBeTruthy();
  });

  it("enters and leaves fullscreen with F, hiding chrome while fullscreen", async () => {
    render(<ThemedApp lesson={makeLesson()} />);
    await pressAsync("f");
    expect(screen.getByTestId("app").className).toContain("is-fullscreen");
    expect(screen.queryByTestId("controls")).toBeNull();
    expect(screen.queryByTestId("sidebar")).toBeNull();

    // Sidebar can still be summoned temporarily, and closes after choosing.
    press("s");
    fireEvent.click(screen.getByRole("button", { name: /Topic B/ }));
    expect(heading()).toBe("Content b1");
    expect(screen.queryByTestId("sidebar")).toBeNull();

    await pressAsync("F");
    expect(screen.getByTestId("app").className).not.toContain("is-fullscreen");
    expect(screen.getByTestId("controls")).toBeTruthy();
  });

  it("Esc exits fullscreen", async () => {
    render(<ThemedApp lesson={makeLesson()} />);
    await pressAsync("f");
    await pressAsync("Escape");
    expect(screen.getByTestId("app").className).not.toContain("is-fullscreen");
  });

  it("shows the dark-theme logo inside the stage by default", () => {
    render(<ThemedApp lesson={makeLesson()} />);
    const logo = within(screen.getByTestId("stage")).getByTestId("branding-logo");
    expect(logo.getAttribute("src")).toBe("/branding/nodalwire-academy-on-dark.png");
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("switches theme and logo with T and the control-bar button", () => {
    render(<ThemedApp lesson={makeLesson()} />);
    press("t");
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(screen.getByTestId("branding-logo").getAttribute("src")).toBe(
      "/branding/nodalwire-academy-on-light.png",
    );
    fireEvent.click(screen.getByTestId("theme-toggle"));
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(screen.getByTestId("branding-logo").getAttribute("src")).toBe(
      "/branding/nodalwire-academy-on-dark.png",
    );
  });

  it("switching theme does not change the current step", () => {
    render(<ThemedApp lesson={makeLesson()} />);
    press("ArrowDown");
    press("ArrowRight");
    press("T");
    expect(heading()).toBe("Content b2");
  });

  it("falls back to the text placeholder if the logo fails to load", () => {
    render(<ThemedApp lesson={makeLesson()} />);
    fireEvent.error(screen.getByTestId("branding-logo"));
    expect(screen.getByTestId("branding-placeholder").textContent).toBe("NodalWire Academy");
    // The other theme's logo is a different file, so it is tried again.
    press("t");
    expect(screen.getByTestId("branding-logo")).toBeTruthy();
  });

  it("uses the text placeholder when no logo is configured", () => {
    render(
      <ThemedApp
        lesson={makeLesson()}
        branding={{ logos: null, heightPx: 64, marginPx: 28, opacity: 0.55, placeholderText: "NodalWire Academy" }}
      />,
    );
    expect(screen.getByTestId("branding-placeholder")).toBeTruthy();
  });

  it("opens the shortcuts panel with ? or the control-bar button, closes with Esc", async () => {
    render(<ThemedApp lesson={makeLesson()} />);
    press("?");
    expect(screen.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeTruthy();
    await pressAsync("Escape");
    expect(screen.queryByTestId("shortcuts-panel")).toBeNull();
    fireEvent.click(screen.getByTitle("Keyboard shortcuts (?)"));
    expect(screen.getByTestId("shortcuts-panel")).toBeTruthy();
    press("?");
    expect(screen.queryByTestId("shortcuts-panel")).toBeNull();
  });

  it("Esc closes the shortcuts panel before leaving fullscreen", async () => {
    render(<ThemedApp lesson={makeLesson()} />);
    await pressAsync("f");
    press("?");
    await pressAsync("Escape");
    expect(screen.queryByTestId("shortcuts-panel")).toBeNull();
    expect(screen.getByTestId("app").className).toContain("is-fullscreen");
    await pressAsync("Escape");
    expect(screen.getByTestId("app").className).not.toContain("is-fullscreen");
  });

  it("renders lesson text as text, never as HTML", () => {
    const lesson = makeLesson();
    const evil = {
      ...lesson,
      topics: [{ ...lesson.topics[0]!, steps: [{ id: "x", title: "x", layout: "stack" as const, blocks: [{ type: "heading" as const, text: "<img src=x onerror=alert(1)>" }] }] }],
    };
    render(<ThemedApp lesson={evil} />);
    expect(heading()).toBe("<img src=x onerror=alert(1)>");
    expect(screen.getByTestId("step-view").querySelector("img")).toBeNull();
  });
});

describe("click to advance", () => {
  it("a left click on the content goes to the next step", () => {
    render(<ThemedApp lesson={makeLesson()} />);
    fireEvent.click(screen.getByTestId("step-view"));
    expect(heading()).toBe("Content a2");
    fireEvent.click(screen.getByTestId("stage"));
    expect(heading()).toBe("Content a3");
  });

  it("stops at the last step of the topic, like →", () => {
    render(<ThemedApp lesson={makeLesson()} />);
    for (let i = 0; i < 5; i++) fireEvent.click(screen.getByTestId("step-view"));
    expect(heading()).toBe("Content a3");
    expect(status()).toBe("Topic 1/3 · Step 3/3");
  });

  it("ignores right/middle clicks and modified clicks", () => {
    render(<ThemedApp lesson={makeLesson()} />);
    const content = screen.getByTestId("step-view");
    fireEvent.click(content, { button: 1 });
    fireEvent.click(content, { button: 2 });
    fireEvent.click(content, { ctrlKey: true });
    fireEvent.click(content, { metaKey: true });
    fireEvent.click(content, { shiftKey: true });
    expect(heading()).toBe("Content a1");
  });

  it("ignores clicks on the letterbox area, sidebar and controls", () => {
    render(<ThemedApp lesson={makeLesson()} />);
    fireEvent.click(screen.getByTestId("stage-container"));
    fireEvent.click(screen.getByTestId("sidebar"));
    fireEvent.click(screen.getByTestId("controls"));
    expect(heading()).toBe("Content a1");
  });

  it("ignores clicks on interactive elements inside the stage", () => {
    render(<ThemedApp lesson={makeLesson()} />);
    const button = document.createElement("button");
    const marked = document.createElement("div");
    marked.setAttribute("data-no-advance", "");
    screen.getByTestId("step-view").append(button, marked);
    fireEvent.click(button);
    fireEvent.click(marked);
    expect(heading()).toBe("Content a1");
  });
});
