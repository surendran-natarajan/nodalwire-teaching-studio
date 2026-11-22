import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { Root } from "../src/Root.tsx";
import type {
  LessonHost,
  LessonHostHandlers,
  LessonPayload,
  PackageLoadError,
  RecentLesson,
} from "../src/shell/lessonHost.ts";
import { makeLesson } from "./fixtures.ts";

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

class FakeHost implements LessonHost {
  canOpenFiles = true;
  handlers: LessonHostHandlers | null = null;
  current: LessonPayload | null = null;
  recent: RecentLesson[] = [];
  openDialog = vi.fn(async () => {});
  openRecent = vi.fn(async (_index: number) => {});
  closeLesson = vi.fn(async () => {});
  subscribe(handlers: LessonHostHandlers) {
    this.handlers = handlers;
    return () => {
      this.handlers = null;
    };
  }
  currentLesson = async () => this.current;
  recentLessons = async () => this.recent;

  loaded(payload: LessonPayload) {
    act(() => this.handlers!.onLoaded(payload));
  }
  failed(fileName: string, error: PackageLoadError) {
    act(() => this.handlers!.onFailed(fileName, error));
  }
}

let nextId = 1;
const payload = (manifest: unknown = makeLesson(), fileName = "demo.nwlesson"): LessonPayload => ({
  loadId: nextId++,
  fileName,
  path: `/lessons/${fileName}`,
  manifest,
  assetCount: 0,
});

async function renderRoot(host: FakeHost) {
  await act(async () => {
    render(<Root host={host} initialTheme="dark" />);
  });
}

const heading = () => screen.queryByTestId("step-view")?.querySelector("h2")?.textContent;

describe("Root: opening lessons", () => {
  it("shows the welcome screen and opens the dialog", async () => {
    const host = new FakeHost();
    await renderRoot(host);
    expect(screen.getByTestId("welcome")).toBeTruthy();
    fireEvent.click(screen.getByTestId("open-lesson"));
    expect(host.openDialog).toHaveBeenCalledOnce();
  });

  it("lists recent lessons and opens one by index", async () => {
    const host = new FakeHost();
    host.recent = [
      { index: 0, title: "Packets", fileName: "packets.nwlesson", folder: "/l" },
      { index: 1, title: "Fibre", fileName: "fibre.nwlesson", folder: "/l" },
    ];
    await renderRoot(host);
    fireEvent.click(screen.getByText("Fibre"));
    expect(host.openRecent).toHaveBeenCalledWith(1);
  });

  it("presents a loaded lesson", async () => {
    const host = new FakeHost();
    await renderRoot(host);
    host.loaded(payload());
    expect(screen.queryByTestId("welcome")).toBeNull();
    expect(heading()).toBe("Content a1");
  });

  it("shows a lesson that was opened before the UI started (Finder double-click)", async () => {
    const host = new FakeHost();
    host.current = payload();
    await renderRoot(host);
    expect(heading()).toBe("Content a1");
  });

  it("restarts at topic 1, step 1 when a new lesson is loaded", async () => {
    const host = new FakeHost();
    await renderRoot(host);
    host.loaded(payload());
    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(heading()).toBe("Content b1");
    host.loaded(payload());
    expect(heading()).toBe("Content a1");
  });

  it("explains package errors on the welcome screen", async () => {
    const host = new FakeHost();
    await renderRoot(host);
    host.failed("bad.nwlesson", { message: "This lesson package is not valid.", details: ["../evil.svg: absolute path"] });
    const panel = screen.getByTestId("load-error");
    expect(panel.textContent).toMatch(/Could not open bad\.nwlesson/);
    expect(panel.textContent).toMatch(/evil\.svg/);
    fireEvent.click(screen.getByLabelText("Dismiss"));
    expect(screen.queryByTestId("load-error")).toBeNull();
  });

  it("rejects an invalid manifest with the validator's issues", async () => {
    const host = new FakeHost();
    await renderRoot(host);
    host.loaded(payload({ formatVersion: "1.0", id: "x" }, "broken.nwlesson"));
    expect(screen.getByTestId("welcome")).toBeTruthy();
    expect(screen.getByTestId("load-error").textContent).toMatch(/lesson\.title/);
  });

  it("keeps the current lesson open when another one fails to load", async () => {
    const host = new FakeHost();
    await renderRoot(host);
    host.loaded(payload());
    fireEvent.keyDown(window, { key: "ArrowRight" });
    host.failed("bad.nwlesson", { message: "Not valid.", details: [] });
    expect(heading()).toBe("Content a2");
    expect(screen.getByTestId("load-error")).toBeTruthy();
  });

  it("returns to the welcome screen when the lesson is closed", async () => {
    const host = new FakeHost();
    await renderRoot(host);
    host.loaded(payload());
    act(() => host.handlers!.onClosed());
    expect(screen.getByTestId("welcome")).toBeTruthy();
  });

  it("shows progress while a package is opening", async () => {
    const host = new FakeHost();
    await renderRoot(host);
    act(() => host.handlers!.onLoading("big.nwlesson"));
    expect(screen.getByTestId("open-lesson").textContent).toMatch(/Opening big\.nwlesson/);
  });

  it("explains that lessons open in the desktop app when run in a browser", async () => {
    const host = new FakeHost();
    host.canOpenFiles = false;
    await renderRoot(host);
    expect(screen.getByTestId("browser-note")).toBeTruthy();
    expect(screen.queryByTestId("open-lesson")).toBeNull();
  });
});

describe("Root: theme", () => {
  it("remembers the theme and starts in the saved one", async () => {
    localStorage.setItem("nodalwire.theme", "light");
    const host = new FakeHost();
    await act(async () => {
      render(<Root host={host} />);
    });
    expect(document.documentElement.dataset.theme).toBe("light");
    fireEvent.keyDown(window, { key: "t" });
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem("nodalwire.theme")).toBe("dark");
  });

  it("T works inside a lesson without double-toggling", async () => {
    const host = new FakeHost();
    await renderRoot(host);
    host.loaded(payload());
    fireEvent.keyDown(window, { key: "t" });
    expect(document.documentElement.dataset.theme).toBe("light");
  });
});
