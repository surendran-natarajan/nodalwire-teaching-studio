import { describe, expect, it } from "vitest";
import {
  addStroke,
  appendPoint,
  clientToStagePoint,
  strokePath,
  strokesForTopic,
  type Point,
} from "../src/annotation/strokes.ts";

describe("pointer to stage coordinates", () => {
  it("maps the same relative position to the same stage point at any size", () => {
    // The stage shown at half size (window) and full size (fullscreen 1080p).
    const small = clientToStagePoint({ left: 100, top: 50, width: 960, height: 540 }, 100 + 480, 50 + 270);
    const full = clientToStagePoint({ left: 0, top: 0, width: 1920, height: 1080 }, 960, 540);
    const letterboxed = clientToStagePoint({ left: 320, top: 0, width: 1920, height: 1080 }, 320 + 960, 540);
    expect(small).toEqual([960, 540]);
    expect(full).toEqual([960, 540]);
    expect(letterboxed).toEqual([960, 540]);
  });

  it("clamps to the stage", () => {
    expect(clientToStagePoint({ left: 0, top: 0, width: 960, height: 540 }, -50, 9999)).toEqual([0, 1080]);
  });

  it("handles an empty rectangle", () => {
    expect(clientToStagePoint({ left: 0, top: 0, width: 0, height: 0 }, 10, 10)).toEqual([0, 0]);
  });
});

describe("stroke building", () => {
  it("skips points that are too close together", () => {
    const pts: Point[] = [];
    expect(appendPoint(pts, [0, 0])).toBe(true);
    expect(appendPoint(pts, [0.2, 0.2])).toBe(false);
    expect(appendPoint(pts, [3, 4])).toBe(true);
    expect(pts).toEqual([[0, 0], [3, 4]]);
  });

  it("draws a dot, a line and a smoothed curve", () => {
    expect(strokePath([])).toBe("");
    expect(strokePath([[5, 5]])).toBe("M5 5l0.01 0");
    expect(strokePath([[0, 0], [10, 0]])).toBe("M0 0L10 0");
    expect(strokePath([[0, 0], [10, 0], [20, 10]])).toBe("M0 0Q10 0 15 5L20 10");
  });
});

describe("topic scoping", () => {
  const stroke = { points: [[1, 1]] as Point[] };

  it("keeps strokes within a topic and hides them in other topics", () => {
    let a = addStroke({ topicIndex: 0, strokes: [] }, 0, stroke);
    a = addStroke(a, 0, stroke);
    expect(strokesForTopic(a, 0)).toHaveLength(2);
    expect(strokesForTopic(a, 1)).toHaveLength(0);
  });

  it("starts fresh when drawing in a different topic", () => {
    const a = addStroke({ topicIndex: 0, strokes: [stroke, stroke] }, 2, stroke);
    expect(a).toEqual({ topicIndex: 2, strokes: [stroke] });
    expect(strokesForTopic(a, 0)).toHaveLength(0);
  });
});
