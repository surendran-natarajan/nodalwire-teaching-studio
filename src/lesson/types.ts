/**
 * Lesson manifest types (NodalWire Lesson Package Specification v1.0).
 *
 * The governing rule:
 *
 *   Each step describes its COMPLETE visual state. What is shown for a step
 *   never depends on which step was shown before it. Animations only decide
 *   HOW the display travels from the previous step's state to this one, and
 *   only when advancing by one step; every other navigation snaps. This
 *   keeps backward navigation and direct topic jumps deterministic.
 */

/** Manifest format version this build understands. */
export const SUPPORTED_FORMAT_VERSION = "1.0" as const;

export interface HeadingBlock {
  readonly type: "heading";
  readonly text: string;
}

export interface ParagraphBlock {
  readonly type: "paragraph";
  readonly text: string;
}

export interface BulletsBlock {
  readonly type: "bullets";
  readonly items: readonly string[];
  /**
   * Optional: indices (0-based) of items to visually emphasise in this step.
   * Lets a sequence of steps walk through a list deterministically.
   */
  readonly emphasis?: readonly number[];
}

/** Target state of one SVG element in a step. Omitted fields use defaults. */
export interface SceneElementState {
  /** Offset from the element's drawn position, in SVG user units. Default 0. */
  readonly x?: number;
  readonly y?: number;
  /** Around the element's centre. Default 1. */
  readonly scale?: number;
  /** Degrees, around the element's centre. Default 0. */
  readonly rotate?: number;
  /** 0–1. Default: the opacity drawn in the SVG. */
  readonly opacity?: number;
}

/** Move an element through waypoints on its way to this step's position. */
export interface SceneMotion {
  readonly target: string;
  /** Intermediate [x, y] offsets passed through, in order. */
  readonly via: readonly (readonly [number, number])[];
  /** Milliseconds. Default: the block's duration × 2. */
  readonly duration?: number;
}

/** An SVG diagram whose elements (by id) are shown, hidden, highlighted or transformed. */
export interface SceneBlock {
  readonly type: "scene";
  /** Package path, e.g. "scenes/network.svg". */
  readonly src: string;
  /** Element ids hidden in this step (every other element is visible). */
  readonly hide?: readonly string[];
  /** Element ids highlighted in this step. */
  readonly highlight?: readonly string[];
  /** Element id → target state in this step. */
  readonly transform?: Readonly<Record<string, SceneElementState>>;
  /** Waypoint motions played when advancing into this step. */
  readonly motion?: readonly SceneMotion[];
  /** Transition duration in milliseconds when advancing into this step. Default 600. */
  readonly duration?: number;
}

export interface ImageBlock {
  readonly type: "image";
  /** Package path, e.g. "images/topology.png". */
  readonly src: string;
  /** Description for accessibility. */
  readonly alt?: string;
  /** "contain" (default) shows the whole image; "cover" fills the area. */
  readonly fit?: "contain" | "cover";
}

export interface VideoBlock {
  readonly type: "video";
  /** Package path, e.g. "videos/demo.mp4". */
  readonly src: string;
  /** Start playing when the step is shown. Default true. */
  readonly autoplay?: boolean;
  /** Play from `start` again when it reaches the end. Default false. */
  readonly loop?: boolean;
  /** Default true, so clip audio never competes with narration. */
  readonly muted?: boolean;
  /** Seconds. Playback starts here every time the step is shown. Default 0. */
  readonly start?: number;
  /** Seconds. Playback stops (or loops) here. Default: end of the clip. */
  readonly end?: number;
}

export type TextBlock = HeadingBlock | ParagraphBlock | BulletsBlock;
export type VisualBlock = SceneBlock | ImageBlock | VideoBlock;
export type ContentBlock = TextBlock | VisualBlock;

export type ContentBlockType = ContentBlock["type"];

export const VISUAL_BLOCK_TYPES: readonly VisualBlock["type"][] = ["scene", "image", "video"];

export function isVisualBlock(block: ContentBlock): block is VisualBlock {
  return block.type === "scene" || block.type === "image" || block.type === "video";
}

/**
 * - "stack" (default): blocks top to bottom; a visual block fills the rest.
 * - "split": text blocks on the left, the visual block on the right.
 */
export type StepLayout = "stack" | "split";

export interface TeachingStep {
  readonly id: string;
  /** Short label shown in the controls bar / sidebar. */
  readonly title: string;
  readonly layout: StepLayout;
  /** At most one visual block (scene, image or video) per step. */
  readonly blocks: readonly ContentBlock[];
}

export interface Topic {
  readonly id: string;
  readonly title: string;
  readonly steps: readonly TeachingStep[];
}

export interface LessonManifest {
  readonly formatVersion: typeof SUPPORTED_FORMAT_VERSION;
  readonly id: string;
  readonly title: string;
  /** Lesson content version (author-controlled, semver recommended). */
  readonly version: string;
  readonly topics: readonly Topic[];
}
