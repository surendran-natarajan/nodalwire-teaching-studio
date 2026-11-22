import type { LessonManifest, SceneBlock } from "../lesson/types.ts";
import { referencedElementIds, sceneBlocks } from "../lesson/validate.ts";

/**
 * Pure scene-state logic: what every managed element looks like in a step,
 * and which animations take the display from one step's state to the next.
 * No DOM access here, so all of it is unit-tested directly.
 */

export interface ElementState {
  readonly visible: boolean;
  /** null = the opacity drawn in the SVG. */
  readonly opacity: number | null;
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly rotate: number;
  readonly highlight: boolean;
}

export type SceneState = ReadonlyMap<string, ElementState>;

export const DEFAULT_ELEMENT_STATE: ElementState = {
  visible: true,
  opacity: null,
  x: 0,
  y: 0,
  scale: 1,
  rotate: 0,
  highlight: false,
};

export const DEFAULT_DURATION_MS = 600;
export const EASING = "cubic-bezier(0.4, 0, 0.2, 1)";

/**
 * Elements the Studio controls for a scene file: every id referenced by any
 * step that uses it. Elements never referenced keep exactly what the SVG
 * draws.
 */
export function managedElementIds(lesson: LessonManifest, src: string): string[] {
  const ids = new Set<string>();
  for (const { block } of sceneBlocks(lesson)) {
    if (block.src === src) referencedElementIds(block).forEach((id) => ids.add(id));
  }
  return [...ids].sort();
}

/** The complete state of every managed element in one step. */
export function resolveSceneState(block: SceneBlock, managed: readonly string[]): SceneState {
  const hidden = new Set(block.hide ?? []);
  const highlighted = new Set(block.highlight ?? []);
  const state = new Map<string, ElementState>();
  for (const id of managed) {
    const t = block.transform?.[id];
    state.set(id, {
      visible: !hidden.has(id),
      opacity: t?.opacity ?? null,
      x: t?.x ?? 0,
      y: t?.y ?? 0,
      scale: t?.scale ?? 1,
      rotate: t?.rotate ?? 0,
      highlight: highlighted.has(id),
    });
  }
  return state;
}

export function isIdentity(s: Pick<ElementState, "x" | "y" | "scale" | "rotate">): boolean {
  return s.x === 0 && s.y === 0 && s.scale === 1 && s.rotate === 0;
}

export function transformString(s: Pick<ElementState, "x" | "y" | "scale" | "rotate">): string {
  return `translate(${s.x}px, ${s.y}px) rotate(${s.rotate}deg) scale(${s.scale})`;
}

/** Effective opacity for animation; `authored` is the SVG's own value. */
export function effectiveOpacity(s: ElementState, authored: number): number {
  return s.visible ? (s.opacity ?? authored) : 0;
}

export interface ElementAnimation {
  readonly id: string;
  readonly keyframes: Keyframe[];
  readonly duration: number;
}

function sameAppearance(a: ElementState, b: ElementState): boolean {
  return (
    a.visible === b.visible &&
    a.opacity === b.opacity &&
    a.x === b.x &&
    a.y === b.y &&
    a.scale === b.scale &&
    a.rotate === b.rotate
  );
}

/**
 * Plan the animations from `from` to `to`. Returns [] when `from` is null
 * (snap). Every animation ends exactly at the `to` state; callers apply
 * `to` as the resting style, so cancelling an animation is always safe.
 */
export function planAnimations(
  from: SceneState | null,
  to: SceneState,
  block: SceneBlock,
  authoredOpacity: (id: string) => number = () => 1,
): ElementAnimation[] {
  if (!from) return [];
  const duration = block.duration ?? DEFAULT_DURATION_MS;
  const motions = new Map((block.motion ?? []).map((m) => [m.target, m]));
  const plans: ElementAnimation[] = [];

  for (const [id, target] of to) {
    const start = from.get(id) ?? DEFAULT_ELEMENT_STATE;
    const authored = authoredOpacity(id);
    const fromOpacity = effectiveOpacity(start, authored);
    const toOpacity = effectiveOpacity(target, authored);
    const motion = motions.get(id);

    if (motion) {
      // Constant speed through the waypoints: offsets by cumulative distance.
      const points: [number, number][] = [[start.x, start.y], ...motion.via.map((p) => [p[0], p[1]] as [number, number]), [target.x, target.y]];
      const lengths = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i]![0], p[1] - points[i]![1]));
      const total = lengths.reduce((a, b) => a + b, 0);
      let travelled = 0;
      const keyframes: Keyframe[] = points.map((p, i) => {
        if (i > 0) travelled += lengths[i - 1]!;
        const offset = total > 0 ? travelled / total : i / (points.length - 1);
        const scale = start.scale + (target.scale - start.scale) * offset;
        const rotate = start.rotate + (target.rotate - start.rotate) * offset;
        return {
          offset,
          transform: transformString({ x: p[0], y: p[1], scale, rotate }),
          opacity: fromOpacity + (toOpacity - fromOpacity) * offset,
          visibility: "visible",
        };
      });
      plans.push({ id, keyframes, duration: motion.duration ?? duration * 2 });
    } else if (!sameAppearance(start, target)) {
      plans.push({
        id,
        keyframes: [
          { transform: transformString(start), opacity: fromOpacity, visibility: "visible" },
          { transform: transformString(target), opacity: toOpacity, visibility: "visible" },
        ],
        duration,
      });
    }
  }
  return plans;
}
