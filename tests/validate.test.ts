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

describe("visual blocks", () => {
  const withBlocks = (blocks: unknown[], layout?: string) => {
    const raw = valid() as { topics: { steps: Record<string, unknown>[] }[] };
    raw.topics[0]!.steps[0]!.blocks = blocks;
    if (layout) raw.topics[0]!.steps[0]!.layout = layout;
    return raw;
  };

  it("accepts scene, image and video blocks with a layout", () => {
    const lesson = parseLessonManifest(
      withBlocks(
        [
          { type: "heading", text: "H" },
          {
            type: "scene",
            src: "scenes/net.svg",
            hide: ["a"],
            highlight: ["b"],
            transform: { packet: { x: 10, y: 0, scale: 1.5, rotate: 45, opacity: 0.5 } },
            motion: [{ target: "packet", via: [[5, 5]], duration: 900 }],
            duration: 500,
          },
        ],
        "split",
      ),
    );
    expect(lesson.topics[0]!.steps[0]!.layout).toBe("split");
    expect(issuesOf(withBlocks([{ type: "image", src: "images/a.png", alt: "A", fit: "cover" }]))).toEqual([]);
    expect(issuesOf(withBlocks([{ type: "video", src: "videos/a.mp4", loop: true, start: 1, end: 5 }]))).toEqual([]);
  });

  it("defaults the layout to stack", () => {
    expect(parseLessonManifest(valid()).topics[0]!.steps[0]!.layout).toBe("stack");
  });

  it.each([
    [{ type: "scene", src: "images/a.png" }, /must be a \.svg file in scenes\//],
    [{ type: "image", src: "images/a.gif" }, /\.png\/\.jpg\/\.jpeg file in images\//],
    [{ type: "video", src: "videos/../a.mp4" }, /\.mp4 file in videos\//],
    [{ type: "scene", src: "scenes/a.svg", hide: ["bad id!"] }, /hide\[0\] must be an SVG element id/],
    [{ type: "scene", src: "scenes/a.svg", transform: { p: { scale: -1 } } }, /scale must be a number/],
    [{ type: "scene", src: "scenes/a.svg", transform: { p: { opacity: 2 } } }, /opacity must be a number from 0 to 1/],
    [{ type: "scene", src: "scenes/a.svg", motion: [{ target: "p", via: [] }] }, /via must be a list/],
    [{ type: "scene", src: "scenes/a.svg", hide: ["p"], motion: [{ target: "p", via: [[1, 1]] }] }, /cannot move while it is hidden/],
    [{ type: "video", src: "videos/a.mp4", start: 5, end: 2 }, /end must be after start/],
    [{ type: "video", src: "videos/a.mp4", autoplay: "yes" }, /autoplay must be true or false/],
  ])("rejects %j", (block, pattern) => {
    expect(issuesOf(withBlocks([block])).join("\n")).toMatch(pattern);
  });

  it("allows at most one visual block per step", () => {
    const blocks = [
      { type: "image", src: "images/a.png" },
      { type: "image", src: "images/b.png" },
    ];
    expect(issuesOf(withBlocks(blocks)).join()).toMatch(/more than one scene\/image\/video/);
  });

  it("rejects unknown layouts", () => {
    expect(issuesOf(withBlocks([{ type: "heading", text: "H" }], "grid")).join()).toMatch(/layout must be/);
  });

  it("checks referenced files against the package", async () => {
    const { checkFileReferences } = await import("../src/lesson/validate.ts");
    const lesson = parseLessonManifest(withBlocks([{ type: "image", src: "images/a.png" }]));
    expect(checkFileReferences(lesson, ["lesson.json", "images/a.png"])).toEqual([]);
    expect(checkFileReferences(lesson, ["lesson.json"])[0]).toMatch(/"images\/a\.png" is not in the package/);
  });
});
