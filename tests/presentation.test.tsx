import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App.tsx";
import type { LessonResources } from "../src/presentation/resources.ts";
import { parseLessonManifest } from "../src/lesson/validate.ts";
import { sanitizeSvg } from "../src/scene/sanitizeSvg.ts";

const SVG = sanitizeSvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50">
  <g id="router"><rect width="20" height="10"/></g><circle id="packet" r="3"/></svg>`);

const resources: LessonResources = {
  assetUrl: (path) => `nwlesson://localhost/${path}`,
  scenes: new Map([["scenes/net.svg", SVG]]),
};

const sceneStep = (id: string, extra: Record<string, unknown>) => ({
  id,
  title: id,
  blocks: [{ type: "heading", text: id }, { type: "scene", src: "scenes/net.svg", ...extra }],
});

const lesson = parseLessonManifest({
  formatVersion: "1.0",
  id: "demo",
  title: "Demo",
  version: "1",
  topics: [
    {
      id: "t1",
      title: "T1",
      steps: [
        sceneStep("s1", { hide: ["router"] }),
        sceneStep("s2", { highlight: ["router"], transform: { packet: { x: 50 } } }),
        sceneStep("s3", { transform: { packet: { x: 90 } }, motion: [{ target: "packet", via: [[70, -10]] }] }),
      ],
    },
    {
      id: "t2",
      title: "T2",
      steps: [
        { id: "v1", title: "v1", blocks: [{ type: "video", src: "videos/clip.mp4", start: 2 }] },
        { id: "v2", title: "v2", blocks: [{ type: "video", src: "videos/clip.mp4", autoplay: false }] },
        { id: "i1", title: "i1", layout: "split", blocks: [{ type: "heading", text: "img" }, { type: "image", src: "images/a.png" }] },
      ],
    },
  ],
});

const animations: { el: Element; keyframes: Keyframe[]; cancel: ReturnType<typeof vi.fn> }[] = [];
let play: ReturnType<typeof vi.fn>;
let pause: ReturnType<typeof vi.fn>;

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

beforeEach(() => {
  animations.length = 0;
  Element.prototype.animate = vi.fn(function (this: Element, keyframes: Keyframe[]) {
    const cancel = vi.fn();
    animations.push({ el: this, keyframes, cancel });
    return { cancel } as unknown as Animation;
  }) as unknown as Element["animate"];
  play = vi.fn(() => Promise.resolve());
  pause = vi.fn();
  HTMLMediaElement.prototype.play = play as unknown as HTMLMediaElement["play"];
  HTMLMediaElement.prototype.pause = pause as unknown as HTMLMediaElement["pause"];
});

afterEach(cleanup);

const press = (key: string) => fireEvent.keyDown(window, { key });
const renderApp = () => render(<App lesson={lesson} theme="dark" onToggleTheme={() => {}} resources={resources} />);
const el = (id: string) => screen.getByTestId("scene").querySelector(`#${id}`) as SVGElement;

describe("scene state and animation", () => {
  it("shows the first step's exact state without animating", () => {
    renderApp();
    expect(el("router").style.visibility).toBe("hidden");
    expect(animations).toHaveLength(0);
  });

  it("animates when advancing by one step and rests at the step's state", () => {
    renderApp();
    press("ArrowRight");
    const ids = animations.map((a) => a.el.id).sort();
    expect(ids).toEqual(["packet", "router"]);
    expect(el("router").style.visibility).toBe("");
    expect(el("router").getAttribute("filter")).toBe("url(#nw-highlight)");
    expect(el("packet").style.transform).toBe("translate(50px) rotate(0deg) scale(1)");
  });

  it("keeps the same SVG element between steps of the same scene", () => {
    renderApp();
    const svg = screen.getByTestId("scene").querySelector("svg");
    press("ArrowRight");
    expect(screen.getByTestId("scene").querySelector("svg")).toBe(svg);
  });

  it("snaps without animation when going back", () => {
    renderApp();
    press("ArrowRight");
    animations.length = 0;
    press("ArrowLeft");
    expect(animations).toHaveLength(0);
    expect(el("router").style.visibility).toBe("hidden");
    expect(el("router").hasAttribute("filter")).toBe(false);
    expect(el("packet").style.transform).toBe("");
  });

  it("snaps when jumping between topics", () => {
    renderApp();
    press("ArrowDown");
    press("ArrowUp");
    expect(animations).toHaveLength(0);
    expect(el("router").style.visibility).toBe("hidden");
  });

  it("cancels a running animation when the presenter moves on", () => {
    renderApp();
    press("ArrowRight");
    const first = [...animations];
    press("ArrowRight");
    for (const a of first) expect(a.cancel).toHaveBeenCalled();
    // The motion step passes through its waypoint.
    const motion = animations.find((a) => a.el.id === "packet" && a.keyframes.length === 3);
    expect(motion).toBeTruthy();
    expect(el("packet").style.transform).toBe("translate(90px) rotate(0deg) scale(1)");
  });

  it("R replays the step's animation", () => {
    renderApp();
    press("ArrowRight");
    animations.length = 0;
    press("r");
    expect(animations.map((a) => a.el.id).sort()).toEqual(["packet", "router"]);
  });

  it("R on a first step fades the scene in", () => {
    renderApp();
    press("R");
    expect(animations).toHaveLength(1);
    expect(animations[0]!.el.tagName.toLowerCase()).toBe("svg");
  });
});

describe("video and image blocks", () => {
  it("starts the video at its start time and plays it", () => {
    renderApp();
    press("ArrowDown");
    const video = screen.getByTestId("video") as HTMLVideoElement;
    expect(video.getAttribute("src")).toBe("nwlesson://localhost/videos/clip.mp4");
    expect(video.currentTime).toBe(2);
    expect(video.muted).toBe(true);
    expect(play).toHaveBeenCalled();
  });

  it("Space toggles playback and R restarts it", () => {
    renderApp();
    press("ArrowDown");
    play.mockClear();
    press(" ");
    // jsdom videos report paused, so the toggle plays.
    expect(play).toHaveBeenCalledTimes(1);
    const video = screen.getByTestId("video") as HTMLVideoElement;
    video.currentTime = 9;
    press("r");
    expect(video.currentTime).toBe(2);
  });

  it("does not autoplay when the lesson says so", () => {
    renderApp();
    press("ArrowDown");
    play.mockClear();
    press("ArrowRight");
    expect(play).not.toHaveBeenCalled();
  });

  it("clicking a video does not advance the step", () => {
    renderApp();
    press("ArrowDown");
    fireEvent.click(screen.getByTestId("video"));
    expect(screen.getByTestId("position-status").textContent).toMatch(/Step 1\/3/);
  });

  it("shows images from the package in a split layout", () => {
    renderApp();
    press("ArrowDown");
    press("ArrowRight");
    press("ArrowRight");
    expect(screen.getByTestId("image").getAttribute("src")).toBe("nwlesson://localhost/images/a.png");
    expect(screen.getByTestId("step-view").className).toContain("layout-split");
  });
});

describe("scene loading failures", () => {
  it("explains a missing scene instead of crashing", async () => {
    await act(async () => {
      render(<App lesson={lesson} theme="dark" onToggleTheme={() => {}} />);
    });
    expect(screen.getByTestId("scene-missing").textContent).toMatch(/scenes\/net\.svg/);
  });
});

describe("blocked autoplay", () => {
  it("shows a play button when the system refuses autoplay, and hides it once playing", async () => {
    play.mockImplementation(() => Promise.reject(new DOMException("needs a gesture", "NotAllowedError")));
    renderApp();
    await act(async () => {
      press("ArrowDown");
      await Promise.resolve();
    });
    const button = screen.getByTestId("video-play");
    play.mockImplementation(() => Promise.resolve());
    fireEvent.click(button);
    expect(play).toHaveBeenCalled();
    fireEvent.play(screen.getByTestId("video"));
    expect(screen.queryByTestId("video-play")).toBeNull();
    // Clicking the button never advances the step.
    expect(screen.getByTestId("position-status").textContent).toMatch(/Step 1\/3/);
  });
});
