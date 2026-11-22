import { describe, expect, it } from "vitest";
import type { SceneBlock } from "../src/lesson/types.ts";
import { parseLessonManifest } from "../src/lesson/validate.ts";
import {
  managedElementIds,
  planAnimations,
  resolveSceneState,
  transformString,
} from "../src/scene/sceneState.ts";
import { entryBetween } from "../src/navigation/navigation.ts";

const MANAGED = ["a", "b", "packet"];
const scene = (extra: Partial<SceneBlock> = {}): SceneBlock => ({ type: "scene", src: "scenes/s.svg", ...extra });

describe("resolveSceneState", () => {
  it("defaults every managed element to visible and untransformed", () => {
    const state = resolveSceneState(scene(), MANAGED);
    expect(state.get("a")).toEqual({ visible: true, opacity: null, x: 0, y: 0, scale: 1, rotate: 0, highlight: false });
  });

  it("applies hide, highlight and transform", () => {
    const state = resolveSceneState(
      scene({ hide: ["a"], highlight: ["b"], transform: { packet: { x: 10, y: -5, scale: 2, rotate: 90, opacity: 0.5 } } }),
      MANAGED,
    );
    expect(state.get("a")!.visible).toBe(false);
    expect(state.get("b")!.highlight).toBe(true);
    expect(state.get("packet")).toMatchObject({ x: 10, y: -5, scale: 2, rotate: 90, opacity: 0.5 });
  });

  it("is a pure function of the block (same input, same state)", () => {
    const block = scene({ hide: ["a"] });
    expect(resolveSceneState(block, MANAGED)).toEqual(resolveSceneState(block, MANAGED));
  });
});

describe("managedElementIds", () => {
  it("collects every id referenced for a scene file across the lesson", () => {
    const lesson = parseLessonManifest({
      formatVersion: "1.0", id: "l", title: "L", version: "1",
      topics: [{ id: "t", title: "T", steps: [
        { id: "s1", title: "S1", blocks: [scene({ hide: ["b"] })] },
        { id: "s2", title: "S2", blocks: [scene({ highlight: ["a"], motion: [{ target: "packet", via: [[1, 1]] }] })] },
        { id: "s3", title: "S3", blocks: [{ type: "scene", src: "scenes/other.svg", hide: ["z"] }] },
      ] }],
    });
    expect(managedElementIds(lesson, "scenes/s.svg")).toEqual(["a", "b", "packet"]);
  });
});

describe("planAnimations", () => {
  it("returns nothing when there is no previous state (snap)", () => {
    expect(planAnimations(null, resolveSceneState(scene(), MANAGED), scene())).toEqual([]);
  });

  it("animates only elements whose appearance changes", () => {
    const from = resolveSceneState(scene({ hide: ["a"] }), MANAGED);
    const block = scene({ highlight: ["b"] });
    const plans = planAnimations(from, resolveSceneState(block, MANAGED), block);
    expect(plans.map((p) => p.id)).toEqual(["a"]); // highlight alone is instant
    expect(plans[0]!.keyframes[0]).toMatchObject({ opacity: 0 });
    expect(plans[0]!.keyframes[1]).toMatchObject({ opacity: 1 });
    expect(plans[0]!.duration).toBe(600);
  });

  it("fades out to hidden using the authored opacity", () => {
    const block = scene({ hide: ["a"], duration: 250 });
    const plans = planAnimations(resolveSceneState(scene(), MANAGED), resolveSceneState(block, MANAGED), block, () => 0.8);
    expect(plans[0]).toMatchObject({ id: "a", duration: 250 });
    expect(plans[0]!.keyframes.map((k) => k.opacity)).toEqual([0.8, 0]);
  });

  it("moves through waypoints at constant speed and ends at the step state", () => {
    const from = resolveSceneState(scene(), MANAGED);
    const block = scene({ transform: { packet: { x: 300, y: 0 } }, motion: [{ target: "packet", via: [[100, 0]] }] });
    const [plan] = planAnimations(from, resolveSceneState(block, MANAGED), block);
    expect(plan!.id).toBe("packet");
    expect(plan!.keyframes.map((k) => k.offset)).toEqual([0, 1 / 3, 1]);
    expect(plan!.keyframes.at(-1)!.transform).toBe(transformString({ x: 300, y: 0, scale: 1, rotate: 0 }));
    expect(plan!.duration).toBe(1200); // default: twice the block duration
  });
});

describe("entryBetween", () => {
  it("animates only when advancing by exactly one step in the same topic", () => {
    expect(entryBetween({ topicIndex: 0, stepIndex: 0 }, { topicIndex: 0, stepIndex: 1 })).toBe("forward");
    expect(entryBetween({ topicIndex: 0, stepIndex: 1 }, { topicIndex: 0, stepIndex: 0 })).toBe("snap");
    expect(entryBetween({ topicIndex: 0, stepIndex: 2 }, { topicIndex: 1, stepIndex: 0 })).toBe("snap");
    expect(entryBetween({ topicIndex: 1, stepIndex: 0 }, { topicIndex: 0, stepIndex: 1 })).toBe("snap");
  });
});
