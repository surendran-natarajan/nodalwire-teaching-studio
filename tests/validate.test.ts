import { describe, expect, it } from "vitest";
import sampleLesson from "../lessons/packet-travel/lesson.json";
import { LessonValidationError, parseLessonManifest } from "../src/lesson/validate.ts";

const valid = () => ({
  formatVersion: "1.0",
  id: "demo",
  title: "Demo",
  version: "1.0.0",
  topics: [{ id: "t1", title: "T1", steps: [{ id: "s1", title: "S1", blocks: [{ type: "paragraph", text: "Hi" }] }] }],
});

function issuesOf(raw: unknown): readonly string[] {
  try {
    parseLessonManifest(raw);
  } catch (err) {
    if (err instanceof LessonValidationError) return err.issues;
    throw err;
  }
  return [];
}

describe("lesson manifest validation", () => {
  it("accepts the bundled sample lesson", () => {
    const lesson = parseLessonManifest(sampleLesson);
    expect(lesson.title).toBe("How Data Packets Travel Through a Network");
    expect(lesson.topics.map((t) => t.title)).toEqual([
      "Network Overview",
      "Packet Forwarding",
      "Latency and Jitter",
      "Summary",
    ]);
    for (const topic of lesson.topics) expect(topic.steps.length).toBeGreaterThan(1);
  });

  it("accepts a minimal valid manifest", () => {
    expect(issuesOf(valid())).toEqual([]);
  });

  it("strips unknown keys so nothing unvalidated reaches the UI", () => {
    const raw = { ...valid(), onload: "alert(1)" } as Record<string, unknown>;
    expect(parseLessonManifest(raw)).not.toHaveProperty("onload");
  });

  it("rejects non-objects", () => {
    expect(issuesOf(null)).toHaveLength(1);
    expect(issuesOf([])).toHaveLength(1);
    expect(issuesOf("lesson")).toHaveLength(1);
  });

  it("rejects an unsupported format version", () => {
    expect(issuesOf({ ...valid(), formatVersion: "2.0" })[0]).toMatch(/formatVersion/);
  });

  it("rejects missing or empty topics", () => {
    expect(issuesOf({ ...valid(), topics: [] })[0]).toMatch(/topics/);
  });

  it("rejects topics with no steps", () => {
    const raw = valid();
    raw.topics[0]!.steps = [];
    expect(issuesOf(raw).join()).toMatch(/steps must be a non-empty array/);
  });

  it("rejects unsupported block types (e.g. raw HTML)", () => {
    const raw = valid() as { topics: { steps: { blocks: unknown[] }[] }[] };
    raw.topics[0]!.steps[0]!.blocks = [{ type: "html", text: "<script>" }];
    expect(issuesOf(raw).join()).toMatch(/not a supported block type/);
  });

  it("rejects duplicate topic and step ids", () => {
    const raw = valid();
    raw.topics.push({ ...raw.topics[0]! });
    raw.topics[0]!.steps.push({ ...raw.topics[0]!.steps[0]! });
    const issues = issuesOf(raw).join("\n");
    expect(issues).toMatch(/duplicate topic id "t1"/);
    expect(issues).toMatch(/duplicate step id "s1"/);
  });

  it("rejects malformed ids", () => {
    expect(issuesOf({ ...valid(), id: "../etc" }).join()).toMatch(/lowercase letters/);
  });

  it("rejects out-of-range emphasis indices", () => {
    const raw = valid() as { topics: { steps: { blocks: unknown[] }[] }[] };
    raw.topics[0]!.steps[0]!.blocks = [{ type: "bullets", items: ["a"], emphasis: [3] }];
    expect(issuesOf(raw).join()).toMatch(/emphasis\[0\]/);
  });

  it("rejects oversized text", () => {
    expect(issuesOf({ ...valid(), title: "x".repeat(5000) }).join()).toMatch(/exceeds/);
  });

  it("reports every issue at once", () => {
    expect(issuesOf({ formatVersion: "9", topics: "nope" }).length).toBeGreaterThanOrEqual(4);
  });
});
