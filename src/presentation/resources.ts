/**
 * Everything a presentation needs from the open package besides the
 * manifest. Prepared by Root when a lesson opens: scenes are fetched,
 * checked and sanitised up front, so nothing loads mid-presentation.
 */
export interface LessonResources {
  /** URL for an asset of the open package (served by the nwlesson:// protocol). */
  readonly assetUrl: (path: string) => string;
  /** Scene src → sanitised SVG (detached; clone before inserting). */
  readonly scenes: ReadonlyMap<string, SVGSVGElement>;
}

export const EMPTY_RESOURCES: LessonResources = {
  assetUrl: (path) => path,
  scenes: new Map(),
};

export type { StepEntry } from "../navigation/navigation.ts";
