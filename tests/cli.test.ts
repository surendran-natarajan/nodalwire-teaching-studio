// @vitest-environment node
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { checkLessonFolder, packLessonFolder } from "../tools/lib/lessonFolder.ts";

const ROOT = resolve(import.meta.dirname, "..");
const SAMPLE = join(ROOT, "lessons/packet-travel");
const PACKED_SAMPLE = join(ROOT, "lessons/build/packet-travel.nwlesson");
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);

const temps: string[] = [];
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "nwlesson-test-"));
  temps.push(dir);
  return dir;
}
afterEach(() => {
  for (const d of temps.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** A valid lesson folder with an image and presenter notes. */
function makeFolder(): string {
  const dir = join(tempDir(), "demo");
  mkdirSync(join(dir, "images"), { recursive: true });
  writeFileSync(join(dir, "lesson.json"), readFileSync(join(SAMPLE, "lesson.json")));
  cpSync(join(SAMPLE, "scenes"), join(dir, "scenes"), { recursive: true });
  writeFileSync(join(dir, "images/topology.png"), PNG);
  writeFileSync(join(dir, "notes.md"), "# notes");
  return dir;
}

function cli(...args: string[]) {
  return spawnSync(process.execPath, [join(ROOT, "tools/nwlesson.ts"), ...args], { encoding: "utf8" });
}

describe("lesson folder checks", () => {
  it("accepts the sample lesson", () => {
    const report = checkLessonFolder(SAMPLE);
    expect(report.errors).toEqual([]);
    expect(report.manifest?.id).toBe("packet-travel");
  });

  it("packages lesson.json and asset folders, but not notes", () => {
    const report = checkLessonFolder(makeFolder());
    expect(report.errors).toEqual([]);
    expect(report.files.map((f) => f.path).sort()).toEqual([
      "images/topology.png",
      "lesson.json",
      "scenes/latency.svg",
      "scenes/network.svg",
    ]);
    expect(report.notPackaged).toEqual(["notes.md"]);
  });

  it("reports a missing or invalid manifest", () => {
    const dir = makeFolder();
    rmSync(join(dir, "lesson.json"));
    expect(checkLessonFolder(dir).errors).toContain("lesson.json is missing");
    writeFileSync(join(dir, "lesson.json"), "{ nope");
    expect(checkLessonFolder(dir).errors.join()).toMatch(/not valid JSON/);
    writeFileSync(join(dir, "lesson.json"), JSON.stringify({ formatVersion: "1.0" }));
    expect(checkLessonFolder(dir).errors.join()).toMatch(/lesson\.id/);
  });

  it("reports bad names, unsupported types and renamed files", () => {
    const dir = makeFolder();
    writeFileSync(join(dir, "images/my photo.png"), PNG);
    writeFileSync(join(dir, "images/page.html"), "<html>");
    writeFileSync(join(dir, "images/fake.png"), "<html>");
    const errors = checkLessonFolder(dir).errors.join("\n");
    expect(errors).toMatch(/my photo\.png/);
    expect(errors).toMatch(/page\.html/);
    expect(errors).toMatch(/fake\.png: not a PNG/);
  });

  it("rejects symbolic links inside asset folders", () => {
    const dir = makeFolder();
    symlinkSync("/etc/hosts", join(dir, "images/link.png"));
    expect(checkLessonFolder(dir).errors.join()).toMatch(/symbolic links/);
  });

  it("ignores macOS metadata files", () => {
    const dir = makeFolder();
    writeFileSync(join(dir, "images/.DS_Store"), "x");
    expect(checkLessonFolder(dir).errors).toEqual([]);
  });
});

describe("packing", () => {
  it("is deterministic and matches the committed sample package", () => {
    const out = join(tempDir(), "packet-travel.nwlesson");
    packLessonFolder(checkLessonFolder(SAMPLE), out);
    expect(readFileSync(out).equals(readFileSync(PACKED_SAMPLE))).toBe(true);
  });

  it("refuses to pack a folder with errors", () => {
    const dir = makeFolder();
    rmSync(join(dir, "lesson.json"));
    expect(() => packLessonFolder(checkLessonFolder(dir), join(dir, "x.nwlesson"))).toThrow();
  });
});

describe("nwlesson CLI", () => {
  it("init creates a lesson that validates and packs", () => {
    const dir = join(tempDir(), "Fibre Basics");
    expect(cli("init", dir, "--title", "Fibre Basics").status).toBe(0);
    const validate = cli("validate", dir);
    expect(validate.status).toBe(0);
    expect(validate.stdout).toMatch(/✓ Valid/);
    const out = join(tempDir(), "fibre.nwlesson");
    const pack = cli("pack", dir, "--out", out);
    expect(pack.status).toBe(0);
    expect(readFileSync(out).subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
    expect(JSON.parse(readFileSync(join(dir, "lesson.json"), "utf8")).id).toBe("fibre-basics");
  });

  it("validate exits 1 and lists problems", () => {
    const dir = makeFolder();
    writeFileSync(join(dir, "images/page.html"), "<html>");
    const result = cli("validate", dir);
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/page\.html/);
  });

  it("pack refuses invalid folders and non-.nwlesson outputs", () => {
    const dir = makeFolder();
    expect(cli("pack", dir, "--out", join(dir, "x.zip")).status).toBe(1);
    rmSync(join(dir, "lesson.json"));
    expect(cli("pack", dir).status).toBe(1);
  });

  it("init does not overwrite an existing lesson", () => {
    expect(cli("init", makeFolder()).status).toBe(1);
  });
});

describe("scene checks", () => {
  it("reports missing scene files and unknown element ids", () => {
    const dir = makeFolder();
    rmSync(join(dir, "scenes/latency.svg"));
    const lesson = JSON.parse(readFileSync(join(dir, "lesson.json"), "utf8"));
    lesson.topics[0].steps[0].blocks[2].hide.push("no-such-element");
    writeFileSync(join(dir, "lesson.json"), JSON.stringify(lesson));
    const errors = checkLessonFolder(dir).errors.join("\n");
    expect(errors).toMatch(/"scenes\/latency\.svg" is not in the package/);
    expect(errors).toMatch(/"no-such-element" is not an element id in scenes\/network\.svg/);
  });

  it("reports unsafe SVG content", () => {
    const dir = makeFolder();
    const svg = readFileSync(join(dir, "scenes/network.svg"), "utf8");
    writeFileSync(join(dir, "scenes/network.svg"), svg.replace("</svg>", '<script>alert(1)</script></svg>'));
    expect(checkLessonFolder(dir).errors.join()).toMatch(/scenes\/network\.svg: <script> is not allowed/);
  });
});
