import { STAGE_HEIGHT, STAGE_WIDTH } from "../presentation/stageGeometry.ts";

/**
 * Pure annotation geometry. Strokes are stored in logical stage coordinates
 * (1920×1080), so they stay aligned with the lesson at any window size, in
 * fullscreen and in an OBS capture.
 */
export type Point = readonly [number, number];

export interface Stroke {
  readonly points: readonly Point[];
}

/** Annotations belong to one topic; changing topic clears them. */
export interface Annotations {
  readonly topicIndex: number;
  readonly strokes: readonly Stroke[];
}

/** Pen width in stage pixels (≈ 5 px in a 1080p recording). */
export const PEN_WIDTH = 5;
/** Points closer than this (stage px) to the previous one are skipped. */
export const MIN_POINT_DISTANCE = 1;
export const MAX_POINTS_PER_STROKE = 10_000;
export const MAX_STROKES = 500;

export interface Rect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Convert a pointer position (CSS px) to stage coordinates using the stage's
 * on-screen rectangle, then clamp to the stage. Works at any scale.
 */
export function clientToStagePoint(rect: Rect, clientX: number, clientY: number): Point {
  if (!(rect.width > 0) || !(rect.height > 0)) return [0, 0];
  const x = ((clientX - rect.left) / rect.width) * STAGE_WIDTH;
  const y = ((clientY - rect.top) / rect.height) * STAGE_HEIGHT;
  const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), max);
  return [clamp(x, STAGE_WIDTH), clamp(y, STAGE_HEIGHT)];
}

/** Append a point unless it is too close to the last one or the stroke is full. */
export function appendPoint(points: Point[], p: Point, minDistance = MIN_POINT_DISTANCE): boolean {
  const last = points[points.length - 1];
  if (points.length >= MAX_POINTS_PER_STROKE) return false;
  if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < minDistance) return false;
  points.push(p);
  return true;
}

const r = (n: number) => Math.round(n * 10) / 10;

/**
 * Smooth SVG path through the points: quadratic curves between midpoints,
 * which removes the jagged look of raw pointer samples. A single point
 * becomes a dot (round line caps on a zero-length segment).
 */
export function strokePath(points: readonly Point[]): string {
  const first = points[0];
  if (!first) return "";
  if (points.length === 1) return `M${r(first[0])} ${r(first[1])}l0.01 0`;
  if (points.length === 2) {
    const b = points[1]!;
    return `M${r(first[0])} ${r(first[1])}L${r(b[0])} ${r(b[1])}`;
  }
  let d = `M${r(first[0])} ${r(first[1])}`;
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i]!;
    const next = points[i + 1]!;
    d += `Q${r(p[0])} ${r(p[1])} ${r((p[0] + next[0]) / 2)} ${r((p[1] + next[1]) / 2)}`;
  }
  const last = points[points.length - 1]!;
  return `${d}L${r(last[0])} ${r(last[1])}`;
}

/** Strokes visible for a topic: annotations from another topic do not show. */
export function strokesForTopic(annotations: Annotations, topicIndex: number): readonly Stroke[] {
  return annotations.topicIndex === topicIndex ? annotations.strokes : [];
}

/** Add a finished stroke for a topic, starting fresh if the topic changed. */
export function addStroke(annotations: Annotations, topicIndex: number, stroke: Stroke): Annotations {
  const current = strokesForTopic(annotations, topicIndex);
  return { topicIndex, strokes: [...current, stroke].slice(-MAX_STROKES) };
}
