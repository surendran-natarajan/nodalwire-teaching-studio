import { describe, expect, it } from "vitest";
import {
  INITIAL_POSITION,
  navigate,
  resolvePosition,
  type NavAction,
  type NavPosition,
} from "../src/navigation/navigation.ts";
import { makeLesson } from "./fixtures.ts";

const lesson = makeLesson();
const run = (actions: NavAction["type"][], start: NavPosition = INITIAL_POSITION) =>
  actions.reduce((pos, type) => navigate(lesson, pos, { type } as NavAction), start);

describe("teaching-step navigation", () => {
  it("advances and retreats within a topic", () => {
    expect(run(["nextStep"])).toEqual({ topicIndex: 0, stepIndex: 1 });
    expect(run(["nextStep", "nextStep", "prevStep"])).toEqual({ topicIndex: 0, stepIndex: 1 });
  });

  it("clamps at the last step instead of changing topic", () => {
    expect(run(["nextStep", "nextStep", "nextStep", "nextStep"])).toEqual({ topicIndex: 0, stepIndex: 2 });
  });

  it("clamps at the first step", () => {
    expect(run(["prevStep"])).toEqual(INITIAL_POSITION);
  });

  it("returns the same object when nothing changes (no needless re-render)", () => {
    expect(navigate(lesson, INITIAL_POSITION, { type: "prevStep" })).toBe(INITIAL_POSITION);
  });
});

describe("topic navigation", () => {
  it("moves to the first step of the next topic", () => {
    expect(run(["nextStep", "nextStep", "nextTopic"])).toEqual({ topicIndex: 1, stepIndex: 0 });
  });

  it("moves to the first step of the previous topic", () => {
    expect(run(["nextTopic", "nextStep", "prevTopic"])).toEqual({ topicIndex: 0, stepIndex: 0 });
  });

  it("clamps at the first and last topic", () => {
    expect(run(["prevTopic"])).toEqual(INITIAL_POSITION);
    const end = run(["nextTopic", "nextTopic"]);
    expect(run(["nextTopic"], end)).toBe(end);
  });

  it("does not reset the step when re-selecting the current topic", () => {
    const pos = run(["nextStep"]);
    expect(navigate(lesson, pos, { type: "goToTopic", topicIndex: 0 })).toBe(pos);
  });

  it("goToTopic jumps directly and clamps out-of-range indices", () => {
    expect(navigate(lesson, INITIAL_POSITION, { type: "goToTopic", topicIndex: 2 })).toEqual({
      topicIndex: 2,
      stepIndex: 0,
    });
    expect(navigate(lesson, INITIAL_POSITION, { type: "goToTopic", topicIndex: 99 }).topicIndex).toBe(2);
    expect(navigate(lesson, INITIAL_POSITION, { type: "goToTopic", topicIndex: 1.5 })).toBe(INITIAL_POSITION);
  });
});

describe("determinism", () => {
  it("resolves the same content regardless of the path taken", () => {
    const viaForward = run(["nextTopic", "nextStep"]);
    const viaDetour = run(["nextTopic", "nextTopic", "prevTopic", "nextStep", "nextStep", "nextStep"]);
    expect(viaDetour).toEqual(viaForward);
    expect(resolvePosition(lesson, viaDetour).step.id).toBe("b2");
  });

  it("every reachable position resolves to valid content", () => {
    const actions: NavAction["type"][] = ["nextStep", "prevStep", "nextTopic", "prevTopic"];
    let pos = INITIAL_POSITION;
    // Deterministic pseudo-random walk.
    let seed = 42;
    for (let i = 0; i < 500; i++) {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      pos = navigate(lesson, pos, { type: actions[seed % actions.length]! } as NavAction);
      expect(() => resolvePosition(lesson, pos)).not.toThrow();
    }
  });

  it("reports boundary flags", () => {
    const r = resolvePosition(lesson, { topicIndex: 1, stepIndex: 1 });
    expect(r).toMatchObject({ isFirstStep: false, isLastStep: true, isFirstTopic: false, isLastTopic: false });
  });
});
