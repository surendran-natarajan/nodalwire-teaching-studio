/**
 * Lesson manifest types (draft of NodalWire Lesson Package Specification v1.0).
 *
 * Phase 1 scope: topics, steps and text content blocks only. Scenes, media and
 * animation instructions are added in Phases 2–3. The governing rule that
 * later phases must keep:
 *
 *   Each step describes its COMPLETE visual state. Rendering a step never
 *   depends on which step was shown before it. This keeps backward navigation
 *   and direct topic jumps deterministic.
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

export type ContentBlock = HeadingBlock | ParagraphBlock | BulletsBlock;

export type ContentBlockType = ContentBlock["type"];

export interface TeachingStep {
  readonly id: string;
  /** Short label shown in the controls bar / sidebar. */
  readonly title: string;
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
