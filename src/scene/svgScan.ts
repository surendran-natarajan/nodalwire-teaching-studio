import type { LessonManifest } from "../lesson/types.ts";
import { referencedElementIds, sceneBlocks } from "../lesson/validate.ts";

/**
 * Text-level checks of an SVG scene, used by both the `nwlesson` CLI (Node,
 * no DOM) and the app when a lesson opens. It reports constructs that the
 * app's sanitiser would strip, so authors learn about them up front, and it
 * collects element ids so step references can be verified.
 *
 * This is NOT the security boundary — sanitizeSvg() is. It is a linter.
 */
export interface SvgScan {
  readonly viewBox: readonly [number, number, number, number] | null;
  readonly ids: ReadonlySet<string>;
  readonly problems: readonly string[];
}

/** Element ids starting with this prefix are reserved for the Studio. */
export const RESERVED_ID_PREFIX = "nw-";

const FORBIDDEN: readonly (readonly [RegExp, string])[] = [
  [/<!DOCTYPE|<!ENTITY/i, "DOCTYPE/ENTITY declarations are not allowed"],
  [/<script\b/i, "<script> is not allowed"],
  [/<foreignObject\b/i, "<foreignObject> is not allowed"],
  [/<style\b/i, "<style> elements are not allowed (use attributes or the Studio's nw- classes)"],
  [/<image\b/i, "<image> is not allowed (use an image block instead)"],
  [/<(?:iframe|object|embed|audio|video|canvas|a)\b/i, "HTML/interactive elements are not allowed"],
  [/\son[a-z]+\s*=/i, "event handler attributes (on…) are not allowed"],
  [/\shref\s*=\s*["'](?!#)/i, "links must point inside the SVG (href=\"#id\")"],
  [/url\(\s*["']?\s*(?!#)/i, "url(…) may only refer to ids inside the SVG (url(#id))"],
  [/javascript:/i, "javascript: URLs are not allowed"],
];

export function scanSvg(text: string): SvgScan {
  const problems: string[] = [];
  for (const [pattern, message] of FORBIDDEN) {
    if (pattern.test(text)) problems.push(message);
  }

  let viewBox: SvgScan["viewBox"] = null;
  const root = /<svg\b[^>]*>/i.exec(text);
  if (!root) {
    problems.push("no <svg> root element");
  } else {
    const vb = /\sviewBox\s*=\s*["']([^"']*)["']/.exec(root[0]);
    const nums = vb?.[1]?.trim().split(/[\s,]+/).map(Number) ?? [];
    if (nums.length === 4 && nums.every(Number.isFinite) && nums[2]! > 0 && nums[3]! > 0) {
      viewBox = [nums[0]!, nums[1]!, nums[2]!, nums[3]!];
    } else {
      problems.push('the <svg> root needs a viewBox="minX minY width height" so it can scale');
    }
  }

  const ids = new Set<string>();
  for (const match of text.matchAll(/\sid\s*=\s*["']([^"']*)["']/g)) {
    const id = match[1]!;
    if (ids.has(id)) problems.push(`duplicate id "${id}"`);
    if (id.startsWith(RESERVED_ID_PREFIX)) problems.push(`id "${id}" uses the reserved "${RESERVED_ID_PREFIX}" prefix`);
    ids.add(id);
  }
  return { viewBox, ids, problems };
}

/**
 * Check every scene reference in a lesson against the scanned SVG files.
 * `scans` maps a scene src (e.g. "scenes/network.svg") to its scan.
 */
export function checkSceneReferences(lesson: LessonManifest, scans: ReadonlyMap<string, SvgScan>): string[] {
  const issues: string[] = [];
  for (const [src, scan] of scans) {
    for (const problem of scan.problems) issues.push(`${src}: ${problem}`);
  }
  for (const { path, block } of sceneBlocks(lesson)) {
    const scan = scans.get(block.src);
    if (!scan) continue; // missing files are reported by the manifest validator
    for (const id of new Set(referencedElementIds(block))) {
      if (!scan.ids.has(id)) issues.push(`${path}: "${id}" is not an element id in ${block.src}`);
    }
  }
  return issues;
}

/** Unique scene sources used by a lesson, in first-use order. */
export function sceneSources(lesson: LessonManifest): string[] {
  return [...new Set(sceneBlocks(lesson).map(({ block }) => block.src))];
}
