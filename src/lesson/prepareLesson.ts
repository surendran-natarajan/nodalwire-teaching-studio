import { sanitizeSvg } from "../scene/sanitizeSvg.ts";
import { checkSceneReferences, sceneSources, scanSvg, type SvgScan } from "../scene/svgScan.ts";
import type { LessonManifest } from "./types.ts";
import { checkFileReferences, LessonValidationError, parseLessonManifest } from "./validate.ts";

export interface PreparedLesson {
  readonly lesson: LessonManifest;
  /** Scene src → sanitised SVG. */
  readonly scenes: ReadonlyMap<string, SVGSVGElement>;
}

/**
 * Everything that happens between "the shell extracted a package" and "the
 * presentation can start": validate the manifest against the package's file
 * list, load every scene, check that each element id a step refers to
 * exists, and sanitise the SVGs. Throws LessonValidationError listing every
 * problem, so a lesson never opens half-working.
 */
export async function prepareLesson(
  manifest: unknown,
  files: readonly string[],
  readAsset: (path: string) => Promise<string>,
): Promise<PreparedLesson> {
  const lesson = parseLessonManifest(manifest);
  const issues: string[] = checkFileReferences(lesson, files);
  const present = new Set(files);
  const sources = sceneSources(lesson).filter((src) => present.has(src));

  const texts = await Promise.all(
    sources.map(async (src) => {
      try {
        return [src, await readAsset(src)] as const;
      } catch (err) {
        issues.push(`${src}: could not be read (${err instanceof Error ? err.message : String(err)})`);
        return null;
      }
    }),
  );

  const scans = new Map<string, SvgScan>();
  const scenes = new Map<string, SVGSVGElement>();
  for (const entry of texts) {
    if (!entry) continue;
    const [src, text] = entry;
    scans.set(src, scanSvg(text));
    try {
      scenes.set(src, sanitizeSvg(text));
    } catch (err) {
      issues.push(`${src}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  issues.push(...checkSceneReferences(lesson, scans));

  if (issues.length > 0) throw new LessonValidationError(issues);
  return { lesson, scenes };
}
