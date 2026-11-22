// End-to-end check of the real sample lesson: the same opening pipeline as
// the app (manifest → file references → SVG scan → sanitise), then the full
// presentation walked forwards, backwards and by jumps.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { App } from "../src/App.tsx";
import { prepareLesson, type PreparedLesson } from "../src/lesson/prepareLesson.ts";
import type { LessonResources } from "../src/presentation/resources.ts";

const SAMPLE = resolve(import.meta.dirname, "../lessons/packet-travel");

function listFiles(dir: string, base = dir): string[] {
  return readdirSync(dir).flatMap((name) => {
    const abs = join(dir, name);
    return statSync(abs).isDirectory() ? listFiles(abs, base) : [relative(base, abs)];
  });
}

let prepared: PreparedLesson;
let resources: LessonResources;

beforeAll(async () => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.animate = vi.fn(() => ({ cancel() {} }) as unknown as Animation) as unknown as Element["animate"];
  const manifest: unknown = JSON.parse(readFileSync(join(SAMPLE, "lesson.json"), "utf8"));
  prepared = await prepareLesson(manifest, listFiles(SAMPLE), async (path) => readFileSync(join(SAMPLE, path), "utf8"));
  resources = { assetUrl: (p) => `nwlesson://localhost/${p}`, scenes: prepared.scenes };
});

afterEach(cleanup);

const press = (key: string) => fireEvent.keyDown(window, { key });

/** Everything visible about the current step: text plus every managed SVG element's state. */
function snapshot(): string {
  const view = screen.getByTestId("step-view");
  const text = view.querySelector(".step-body")?.textContent ?? "";
  const scene = view.querySelector('[data-testid="scene"] svg');
  const elements = scene
    ? [...scene.querySelectorAll<SVGElement>("[id]")]
        .filter((el) => el.style.length > 0 || el.hasAttribute("filter"))
        .map((el) => `${el.id}:${el.style.visibility}|${el.style.opacity}|${el.style.transform}|${el.getAttribute("filter") ?? ""}`)
        .join(";")
    : "";
  return `${text}\n${view.querySelector('[data-testid="scene"]')?.getAttribute("data-src") ?? "-"}\n${elements}`;
}

function renderSample(theme: "dark" | "light" = "dark") {
  render(<App lesson={prepared.lesson} theme={theme} onToggleTheme={() => {}} resources={resources} />);
}

describe("sample lesson end to end", () => {
  it("opens through the real pipeline with all scenes sanitised", () => {
    expect(prepared.lesson.topics.map((t) => t.title)).toEqual([
      "Network Overview",
      "Packet Forwarding",
      "Latency and Jitter",
      "Summary",
    ]);
    expect([...prepared.scenes.keys()].sort()).toEqual(["scenes/latency.svg", "scenes/network.svg"]);
  });

  it("every step looks the same whether reached forward, backward or by a jump", () => {
    const lesson = prepared.lesson;

    // 1. Forward through every step (animated route).
    renderSample();
    const forward: string[][] = [];
    lesson.topics.forEach((topic, t) => {
      if (t > 0) press("ArrowDown");
      forward.push([snapshot()]);
      for (let s = 1; s < topic.steps.length; s++) {
        press("ArrowRight");
        forward[t]!.push(snapshot());
      }
    });

    // Guard against a vacuous comparison: snapshots must carry real scene state.
    expect(forward[1]![1]).toMatch(/packet:\|\|translate\(670px, -120px\)/);
    expect(forward[1]![1]).toMatch(/router-1:.*url\(#nw-highlight\)/);
    expect(forward[0]![0]).toMatch(/routers:hidden\|0/);
    expect(new Set(forward.flat()).size).toBe(forward.flat().length);

    // 2. Backward through every topic (snap route).
    for (let t = lesson.topics.length - 1; t >= 0; t--) {
      for (let s = lesson.topics[t]!.steps.length - 1; s >= 0; s--) {
        expect(snapshot(), `back to topic ${t} step ${s}`).toBe(forward[t]![s]);
        if (s > 0) press("ArrowLeft");
      }
      if (t > 0) {
        press("ArrowUp");
        const steps = lesson.topics[t - 1]!.steps.length;
        for (let s = 1; s < steps; s++) press("ArrowRight");
      }
    }
    cleanup();

    // 3. Jump directly to each topic from the sidebar, then step through.
    renderSample();
    for (let t = lesson.topics.length - 1; t >= 0; t--) {
      fireEvent.click(screen.getByRole("button", { name: new RegExp(lesson.topics[t]!.title) }));
      expect(snapshot(), `jump to topic ${t}`).toBe(forward[t]![0]);
    }
  });

  it("replaying a step and drawing on it never change its state", () => {
    renderSample();
    press("ArrowDown");
    press("ArrowRight");
    const before = snapshot();
    press("r");
    press("i");
    press("c");
    press("Escape");
    expect(snapshot()).toBe(before);
  });

  it("renders every step in both themes without errors", () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const theme of ["dark", "light"] as const) {
      renderSample(theme);
      prepared.lesson.topics.forEach((topic, t) => {
        if (t > 0) press("ArrowDown");
        for (let s = 1; s < topic.steps.length; s++) press("ArrowRight");
      });
      expect(screen.queryByTestId("scene-missing")).toBeNull();
      cleanup();
    }
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it("the sidebar, fullscreen state and annotation layer coexist on every topic", async () => {
    renderSample();
    for (const topic of prepared.lesson.topics) {
      fireEvent.click(screen.getByRole("button", { name: new RegExp(topic.title) }));
      expect(screen.getByTestId("annotation-layer")).toBeTruthy();
    }
    await act(async () => {});
  });
});
