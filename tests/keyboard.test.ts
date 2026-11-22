import { describe, expect, it } from "vitest";
import { commandForKey } from "../src/navigation/keyboard.ts";

const key = (k: string, mods: Partial<{ metaKey: boolean; ctrlKey: boolean; altKey: boolean }> = {}) =>
  commandForKey({ key: k, metaKey: false, ctrlKey: false, altKey: false, ...mods });

describe("keyboard shortcuts", () => {
  it("maps arrows to two-level navigation", () => {
    expect(key("ArrowRight")).toEqual({ kind: "nav", action: { type: "nextStep" } });
    expect(key("ArrowLeft")).toEqual({ kind: "nav", action: { type: "prevStep" } });
    expect(key("ArrowDown")).toEqual({ kind: "nav", action: { type: "nextTopic" } });
    expect(key("ArrowUp")).toEqual({ kind: "nav", action: { type: "prevTopic" } });
  });

  it("maps S and F case-insensitively", () => {
    expect(key("s")).toEqual({ kind: "toggleSidebar" });
    expect(key("S")).toEqual({ kind: "toggleSidebar" });
    expect(key("f")).toEqual({ kind: "toggleFullscreen" });
    expect(key("F")).toEqual({ kind: "toggleFullscreen" });
  });

  it("ignores keys combined with system modifiers", () => {
    expect(key("f", { metaKey: true })).toBeNull();
    expect(key("ArrowRight", { ctrlKey: true })).toBeNull();
    expect(key("s", { altKey: true })).toBeNull();
  });

  it("maps I to drawing mode and C to clear", () => {
    expect(key("i")).toEqual({ kind: "toggleAnnotation" });
    expect(key("I")).toEqual({ kind: "toggleAnnotation" });
    expect(key("c")).toEqual({ kind: "clearAnnotations" });
    expect(key("C")).toEqual({ kind: "clearAnnotations" });
  });
});

describe("shortcut reference", () => {
  it("maps ? to the shortcuts panel", () => {
    expect(key("?")).toEqual({ kind: "toggleShortcuts" });
  });

  it("lists only keys that are actually bound", async () => {
    const { SHORTCUTS } = await import("../src/navigation/keyboard");
    for (const item of SHORTCUTS.flatMap((g) => g.items)) {
      for (const k of item.eventKeys) expect(key(k), `${k} should be bound`).not.toBeNull();
    }
  });
});

describe("presentation media keys", () => {
  it("maps R to replay and Space to play/pause", () => {
    expect(key("r")).toEqual({ kind: "replayStep" });
    expect(key("R")).toEqual({ kind: "replayStep" });
    expect(key(" ")).toEqual({ kind: "toggleMedia" });
  });
});
