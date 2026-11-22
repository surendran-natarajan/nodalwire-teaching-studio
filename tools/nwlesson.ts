#!/usr/bin/env node
/**
 * nwlesson — authoring tool for NodalWire lesson packages.
 *
 *   nwlesson init <folder> [--id <id>] [--title <title>]
 *   nwlesson validate <folder>
 *   nwlesson pack <folder> [--out <file.nwlesson>]
 *
 * Runs directly on Node 22.18+ (built-in TypeScript type stripping). It
 * uses the same manifest validator and package rules as the Teaching Studio
 * app, so a lesson that packs without errors will open in the Studio.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { PACKAGE_EXTENSION } from "../src/lesson/packageRules.ts";
import { checkLessonFolder, defaultOutputPath, packLessonFolder, type FolderReport } from "./lib/lessonFolder.ts";

const HELP = `nwlesson — NodalWire lesson package tool

Usage:
  nwlesson init <folder> [--id <id>] [--title <title>]
      Create a new lesson folder with a minimal valid lesson.json.

  nwlesson validate <folder>
      Check a lesson folder. Exits with code 1 if there are errors.

  nwlesson pack <folder> [--out <file${PACKAGE_EXTENSION}>]
      Validate, then build the package. Default output:
      <folder's parent>/build/<lesson-id>${PACKAGE_EXTENSION}

Folder layout:
  lesson.json                 required
  scenes/ images/ videos/ assets/   packaged (svg, png, jpg, jpeg, mp4)
  anything else (notes.md …)  kept in the folder, not packaged
`;

const fmtBytes = (n: number) =>
  n < 1024 ? `${n} B` : n < 1024 ** 2 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 ** 2).toFixed(1)} MB`;

function printReport(report: FolderReport): void {
  const where = relative(process.cwd(), report.folder) || ".";
  if (report.manifest) {
    const steps = report.manifest.topics.reduce((n, t) => n + t.steps.length, 0);
    console.log(`Lesson   ${report.manifest.title}  (${report.manifest.id} v${report.manifest.version})`);
    console.log(`Content  ${report.manifest.topics.length} topics, ${steps} steps`);
  }
  console.log(`Folder   ${where}`);
  console.log(`Files    ${report.files.length} to package, ${fmtBytes(report.totalBytes)}`);
  if (report.notPackaged.length > 0) {
    console.log(`Skipped  ${report.notPackaged.join(", ")}  (not packaged)`);
  }
  if (report.errors.length > 0) {
    console.error(`\n✗ ${report.errors.length} error(s):`);
    for (const e of report.errors) console.error(`  - ${e}`);
  } else {
    console.log("\n✓ Valid");
  }
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}

function init(folder: string, id: string | undefined, title: string | undefined): number {
  const root = resolve(folder);
  if (existsSync(join(root, "lesson.json"))) {
    console.error(`✗ ${join(folder, "lesson.json")} already exists`);
    return 1;
  }
  const lessonTitle = title ?? "Untitled Lesson";
  const lessonId = id ?? (slugify(basename(root)) || "lesson");
  const manifest = {
    formatVersion: "1.0",
    id: lessonId,
    title: lessonTitle,
    version: "0.1.0",
    topics: [
      {
        id: "introduction",
        title: "Introduction",
        steps: [
          {
            id: "welcome",
            title: "Welcome",
            blocks: [
              { type: "heading", text: lessonTitle },
              { type: "paragraph", text: "Replace this with the first teaching step." },
            ],
          },
        ],
      },
    ],
  };
  mkdirSync(root, { recursive: true });
  writeFileSync(join(root, "lesson.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  if (!existsSync(join(root, "notes.md"))) {
    writeFileSync(
      join(root, "notes.md"),
      `# ${lessonTitle} — presenter notes\n\nNot packaged. Use for the outline, narration and talking points.\n`,
    );
  }
  console.log(`✓ Created ${relative(process.cwd(), root) || "."}/lesson.json and notes.md`);
  console.log(`  Next: edit lesson.json, then run: nwlesson validate ${folder}`);
  return 0;
}

function main(argv: string[]): number {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      out: { type: "string", short: "o" },
      id: { type: "string" },
      title: { type: "string" },
      help: { type: "boolean", short: "h" },
    },
  });
  const [command, folder] = positionals;
  if (values.help || !command) {
    console.log(HELP);
    return command || values.help ? 0 : 1;
  }
  if (!folder) {
    console.error(`✗ missing <folder>\n\n${HELP}`);
    return 1;
  }

  switch (command) {
    case "init":
      return init(folder, values.id, values.title);
    case "validate": {
      const report = checkLessonFolder(folder);
      printReport(report);
      return report.errors.length > 0 ? 1 : 0;
    }
    case "pack": {
      const report = checkLessonFolder(folder);
      printReport(report);
      if (report.errors.length > 0) {
        console.error("\nNot packed: fix the errors above first.");
        return 1;
      }
      const out = resolve(values.out ?? defaultOutputPath(report));
      if (!out.endsWith(PACKAGE_EXTENSION)) {
        console.error(`✗ output file must end with ${PACKAGE_EXTENSION}`);
        return 1;
      }
      mkdirSync(dirname(out), { recursive: true });
      const size = packLessonFolder(report, out);
      console.log(`\n✓ Packed ${relative(process.cwd(), out)} (${fmtBytes(size)})`);
      return 0;
    }
    default:
      console.error(`✗ unknown command "${command}"\n\n${HELP}`);
      return 1;
  }
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (err) {
  console.error(`✗ ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
}
