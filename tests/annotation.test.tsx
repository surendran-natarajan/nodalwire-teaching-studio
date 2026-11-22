import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { App } from "../src/App.tsx";
import { makeLesson } from "./fixtures.ts";

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  // jsdom has no layout: report the stage at half size (960×540) at the origin.
  SVGElement.prototype.getBoundingClientRect = function () {
    return { left: 0, top: 0, width: 960, height: 540, right: 960, bottom: 540, x: 0, y: 0, toJSON() {} } as DOMRect;
  };
  // jsdom lacks PointerEvent; a MouseEvent with pointerId is enough here.
  if (typeof window.PointerEvent === "undefined") {
    class PointerEventPolyfill extends MouseEvent {
      pointerId: number;
      constructor(type: string, init: PointerEventInit = {}) {
        super(type, init);
        this.pointerId = init.pointerId ?? 1;
      }
    }
    window.PointerEvent = PointerEventPolyfill as unknown as typeof PointerEvent;
  }
});

afterEach(cleanup);

const press = (key: string) => fireEvent.keyDown(window, { key });
const layer = () => screen.getByTestId("annotation-layer");
const strokes = () => screen.queryAllByTestId("annotation-stroke");
const heading = () => screen.getByTestId("step-view").querySelector("h2")?.textContent;

function draw(points: [number, number][], pointerId = 1) {
  const [first, ...rest] = points;
  fireEvent.pointerDown(layer(), { pointerId, button: 0, clientX: first![0], clientY: first![1] });
  for (const [x, y] of rest) fireEvent.pointerMove(layer(), { pointerId, clientX: x, clientY: y });
  fireEvent.pointerUp(layer(), { pointerId, button: 0 });
}

const renderApp = () => render(<App lesson={makeLesson()} theme="dark" onToggleTheme={() => {}} />);

describe("annotation", () => {
  it("does nothing until drawing mode is on", () => {
    renderApp();
    draw([[10, 10], [100, 100]]);
    expect(strokes()).toHaveLength(0);
    expect(layer().classList.contains("is-active")).toBe(false);
  });

  it("I turns drawing mode on with an indicator; strokes are stored in stage coordinates", () => {
    renderApp();
    press("i");
    expect(layer().classList.contains("is-active")).toBe(true);
    expect(layer().querySelector(".annotation-frame")).toBeTruthy();
    draw([[100, 50], [200, 50], [300, 150]]);
    expect(strokes()).toHaveLength(1);
    // Client (100,50) on a half-size stage is stage (200,100).
    expect(strokes()[0]!.getAttribute("d")).toMatch(/^M200 100/);
  });

  it("drawing never advances the step, but arrow keys still do", () => {
    renderApp();
    press("i");
    draw([[10, 10], [50, 50]]);
    fireEvent.click(layer());
    expect(heading()).toBe("Content a1");
    press("ArrowRight");
    expect(heading()).toBe("Content a2");
  });

  it("keeps drawings across steps of a topic and clears them on a topic change", () => {
    renderApp();
    press("i");
    draw([[10, 10], [50, 50]]);
    press("ArrowRight");
    press("ArrowRight");
    press("ArrowLeft");
    expect(strokes()).toHaveLength(1);
    press("ArrowDown");
    expect(strokes()).toHaveLength(0);
    press("ArrowUp");
    expect(strokes()).toHaveLength(0);
  });

  it("C clears drawings without touching the lesson", () => {
    renderApp();
    press("i");
    draw([[10, 10], [50, 50]]);
    draw([[60, 60], [90, 90]]);
    const before = screen.getByTestId("step-view").innerHTML;
    press("c");
    expect(strokes()).toHaveLength(0);
    expect(screen.getByTestId("step-view").innerHTML).toBe(before);
  });

  it("Esc leaves drawing mode and keeps the drawings; click-to-advance comes back", () => {
    renderApp();
    press("i");
    draw([[10, 10], [50, 50]]);
    press("Escape");
    expect(layer().classList.contains("is-active")).toBe(false);
    expect(strokes()).toHaveLength(1);
    fireEvent.click(screen.getByTestId("step-view"));
    expect(heading()).toBe("Content a2");
  });

  it("I again also leaves drawing mode", () => {
    renderApp();
    press("i");
    press("I");
    expect(layer().classList.contains("is-active")).toBe(false);
  });

  it("ignores right-button presses and a second simultaneous pointer", () => {
    renderApp();
    press("i");
    fireEvent.pointerDown(layer(), { pointerId: 1, button: 2, clientX: 5, clientY: 5 });
    fireEvent.pointerUp(layer(), { pointerId: 1, button: 2 });
    expect(strokes()).toHaveLength(0);

    fireEvent.pointerDown(layer(), { pointerId: 1, button: 0, clientX: 5, clientY: 5 });
    fireEvent.pointerDown(layer(), { pointerId: 2, button: 0, clientX: 400, clientY: 400 });
    fireEvent.pointerMove(layer(), { pointerId: 2, clientX: 450, clientY: 450 });
    fireEvent.pointerUp(layer(), { pointerId: 2 });
    fireEvent.pointerMove(layer(), { pointerId: 1, clientX: 20, clientY: 20 });
    fireEvent.pointerUp(layer(), { pointerId: 1 });
    expect(strokes()).toHaveLength(1);
    expect(strokes()[0]!.getAttribute("d")).toMatch(/^M10 10/);
  });

  it("the control bar toggles drawing and clears", () => {
    renderApp();
    fireEvent.click(screen.getByTestId("annotate-toggle"));
    expect(layer().classList.contains("is-active")).toBe(true);
    expect((screen.getByTestId("annotate-clear") as HTMLButtonElement).disabled).toBe(true);
    draw([[10, 10], [50, 50]]);
    expect((screen.getByTestId("annotate-clear") as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByTestId("annotate-clear"));
    expect(strokes()).toHaveLength(0);
  });

  it("Esc closes the shortcuts panel before leaving drawing mode", () => {
    renderApp();
    press("i");
    press("?");
    press("Escape");
    expect(screen.queryByTestId("shortcuts-panel")).toBeNull();
    expect(layer().classList.contains("is-active")).toBe(true);
  });
});
