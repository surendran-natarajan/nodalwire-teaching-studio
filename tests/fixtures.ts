import type { LessonManifest } from "../src/lesson/types.ts";
import { parseLessonManifest } from "../src/lesson/validate.ts";

/** Small lesson: topic A has 3 steps, B has 2, C has 1. */
export function makeLesson(): LessonManifest {
  const step = (id: string) => ({
    id,
    title: `Step ${id}`,
    blocks: [{ type: "heading", text: `Content ${id}` }],
  });
  return parseLessonManifest({
    formatVersion: "1.0",
    id: "fixture",
    title: "Fixture lesson",
    version: "1.0.0",
    topics: [
      { id: "a", title: "Topic A", steps: [step("a1"), step("a2"), step("a3")] },
      { id: "b", title: "Topic B", steps: [step("b1"), step("b2")] },
      { id: "c", title: "Topic C", steps: [step("c1")] },
    ],
  });
}
