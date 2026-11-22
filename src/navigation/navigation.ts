import type { LessonManifest, TeachingStep, Topic } from "../lesson/types.ts";

/**
 * Two-level navigation state, kept completely separate from rendering.
 *
 * The position (topicIndex, stepIndex) is the ONLY navigation state. What is
 * displayed is a pure function of that position, so moving backward, jumping
 * between topics, or replaying a step always yields the same visuals.
 *
 * Boundary behaviour (deliberate): step navigation is clamped inside the
 * current topic. Pressing → on the last step does not silently move to the
 * next topic, because changing topics is a distinct presenter action (↓) and,
 * from Phase 4, clears annotations.
 */
export interface NavPosition {
  readonly topicIndex: number;
  readonly stepIndex: number;
}

export type NavAction =
  | { readonly type: "nextStep" }
  | { readonly type: "prevStep" }
  | { readonly type: "nextTopic" }
  | { readonly type: "prevTopic" }
  | { readonly type: "goToTopic"; readonly topicIndex: number };

export const INITIAL_POSITION: NavPosition = { topicIndex: 0, stepIndex: 0 };

/**
 * How a step was reached. Scenes animate only for "forward" (advancing by
 * exactly one step within a topic) and "replay"; everything else snaps to
 * the step's state, which is what keeps backward navigation deterministic.
 */
export type StepEntry = "snap" | "forward" | "replay";

export function entryBetween(from: NavPosition, to: NavPosition): StepEntry {
  return to.topicIndex === from.topicIndex && to.stepIndex === from.stepIndex + 1 ? "forward" : "snap";
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function stepCount(lesson: LessonManifest, topicIndex: number): number {
  return lesson.topics[topicIndex]?.steps.length ?? 0;
}

/** Changing topic always lands on the topic's first step. */
function enterTopic(lesson: LessonManifest, pos: NavPosition, topicIndex: number): NavPosition {
  const target = clamp(topicIndex, 0, lesson.topics.length - 1);
  if (target === pos.topicIndex) return pos;
  return { topicIndex: target, stepIndex: 0 };
}

export function navigate(lesson: LessonManifest, pos: NavPosition, action: NavAction): NavPosition {
  if (lesson.topics.length === 0) return INITIAL_POSITION;

  switch (action.type) {
    case "nextStep": {
      const last = stepCount(lesson, pos.topicIndex) - 1;
      return pos.stepIndex >= last ? pos : { ...pos, stepIndex: pos.stepIndex + 1 };
    }
    case "prevStep":
      return pos.stepIndex <= 0 ? pos : { ...pos, stepIndex: pos.stepIndex - 1 };
    case "nextTopic":
      return enterTopic(lesson, pos, pos.topicIndex + 1);
    case "prevTopic":
      return enterTopic(lesson, pos, pos.topicIndex - 1);
    case "goToTopic":
      if (!Number.isInteger(action.topicIndex)) return pos;
      return enterTopic(lesson, pos, action.topicIndex);
  }
}

export interface ResolvedPosition {
  readonly topic: Topic;
  readonly step: TeachingStep;
  readonly isFirstStep: boolean;
  readonly isLastStep: boolean;
  readonly isFirstTopic: boolean;
  readonly isLastTopic: boolean;
}

/** Resolve a position to the lesson content it refers to. */
export function resolvePosition(lesson: LessonManifest, pos: NavPosition): ResolvedPosition {
  const topic = lesson.topics[pos.topicIndex];
  const step = topic?.steps[pos.stepIndex];
  if (!topic || !step) {
    throw new Error(`Navigation position out of range: ${JSON.stringify(pos)}`);
  }
  return {
    topic,
    step,
    isFirstStep: pos.stepIndex === 0,
    isLastStep: pos.stepIndex === topic.steps.length - 1,
    isFirstTopic: pos.topicIndex === 0,
    isLastTopic: pos.topicIndex === lesson.topics.length - 1,
  };
}
