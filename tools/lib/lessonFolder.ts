import { closeSync, lstatSync, openSync, readdirSync, readFileSync, readSync, rmSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import type { LessonManifest } from "../../src/lesson/types.ts";
import { checkFileReferences, LessonValidationError, parseLessonManifest } from "../../src/lesson/validate.ts";
import {
  checkEntryPath,
  checkMagicBytes,
  extensionOf,
  isIgnoredPath,
  PACKAGE_EXTENSION,
  PACKAGE_RULES,
  type PackageRules,
} from "../../src/lesson/packageRules.ts";
import { checkSceneReferences, sceneSources, scanSvg, type SvgScan } from "../../src/scene/svgScan.ts";
import { writeZip } from "./zipWriter.ts";

/**
 * Checks a lesson SOURCE folder against the package rules and the manifest
 * validator, and packs it into a .nwlesson archive.
 *
 * Folder layout:  lesson.json + scenes/ images/ videos/ assets/
 * Anything else at the top level (notes.md, README.md, .git, …) is reported
 * as "not packaged" and left out of the archive.
 */
export interface FolderFile {
  /** Forward-slash path relative to the lesson folder. */
  readonly path: string;
  readonly absPath: string;
  readonly size: number;
}

export interface FolderReport {
  readonly folder: string;
  readonly manifest: LessonManifest | null;
  readonly files: readonly FolderFile[];
  readonly errors: readonly string[];
  /** Top-level items that exist but are not packaged. */
  readonly notPackaged: readonly string[];
  readonly totalBytes: number;
}

const MAGIC_HEAD_BYTES = 64;

function readHead(absPath: string): Uint8Array {
  const buf = Buffer.alloc(MAGIC_HEAD_BYTES);
  const fd = openSync(absPath, "r");
  try {
    return buf.subarray(0, readSync(fd, buf, 0, MAGIC_HEAD_BYTES, 0));
  } finally {
    closeSync(fd);
  }
}

export function checkLessonFolder(folder: string, rules: PackageRules = PACKAGE_RULES): FolderReport {
  const root = resolve(folder);
  const errors: string[] = [];
  const notPackaged: string[] = [];
  const files: FolderFile[] = [];
  let manifest: LessonManifest | null = null;

  let rootStat;
  try {
    rootStat = statSync(root);
  } catch {
    return { folder: root, manifest, files, errors: [`folder not found: ${root}`], notPackaged, totalBytes: 0 };
  }
  if (!rootStat.isDirectory()) {
    return { folder: root, manifest, files, errors: [`not a folder: ${root}`], notPackaged, totalBytes: 0 };
  }

  const walk = (relDir: string) => {
    for (const name of readdirSync(join(root, relDir)).sort()) {
      const rel = relDir ? `${relDir}/${name}` : name;
      const abs = join(root, rel);
      if (isIgnoredPath(rel, rules)) continue;
      const st = lstatSync(abs);
      if (st.isSymbolicLink()) {
        errors.push(`${rel}: symbolic links are not allowed in a lesson package`);
      } else if (st.isDirectory()) {
        walk(rel);
      } else if (st.isFile()) {
        const reason = checkEntryPath(rel, rules);
        if (reason) errors.push(`${rel}: ${reason}`);
        else if (st.size > rules.maxEntryBytes) errors.push(`${rel}: file larger than ${rules.maxEntryBytes} bytes`);
        else files.push({ path: rel, absPath: abs, size: st.size });
      }
    }
  };

  // Top level: only lesson.json and the allowed folders are packaged.
  for (const name of readdirSync(root).sort()) {
    if (isIgnoredPath(name, rules)) continue;
    const abs = join(root, name);
    const st = lstatSync(abs);
    if (name === rules.manifestName && st.isFile()) {
      files.push({ path: name, absPath: abs, size: st.size });
    } else if (rules.allowedRootDirs.includes(name) && st.isDirectory()) {
      walk(name);
    } else {
      notPackaged.push(st.isDirectory() ? `${name}/` : name);
    }
  }

  const manifestFile = files.find((f) => f.path === rules.manifestName);
  if (!manifestFile) {
    errors.push(`${rules.manifestName} is missing`);
  } else if (manifestFile.size > rules.maxManifestBytes) {
    errors.push(`${rules.manifestName}: larger than ${rules.maxManifestBytes} bytes`);
  } else {
    try {
      const raw: unknown = JSON.parse(readFileSync(manifestFile.absPath, "utf8"));
      manifest = parseLessonManifest(raw);
    } catch (err) {
      if (err instanceof LessonValidationError) {
        errors.push(...err.issues.map((issue) => `${rules.manifestName}: ${issue}`));
      } else if (err instanceof SyntaxError) {
        errors.push(`${rules.manifestName}: not valid JSON (${err.message})`);
      } else {
        throw err;
      }
    }
  }

  if (manifest) {
    errors.push(...checkFileReferences(manifest, files.map((f) => f.path)).map((i) => `${rules.manifestName}: ${i}`));
    const scans = new Map<string, SvgScan>();
    for (const src of sceneSources(manifest)) {
      const file = files.find((f) => f.path === src);
      if (file) scans.set(src, scanSvg(readFileSync(file.absPath, "utf8")));
    }
    errors.push(...checkSceneReferences(manifest, scans));
  }

  for (const file of files) {
    if (file.path === rules.manifestName) continue;
    const reason = checkMagicBytes(file.path, readHead(file.absPath));
    if (reason) errors.push(`${file.path}: ${reason}`);
  }

  if (files.length > rules.maxEntries) errors.push(`too many files: ${files.length} (max ${rules.maxEntries})`);
  const totalBytes = files.reduce((sum, f) => sum + f.size, 0);
  if (totalBytes > rules.maxTotalUncompressedBytes) {
    errors.push(`lesson is ${totalBytes} bytes in total (max ${rules.maxTotalUncompressedBytes})`);
  }

  return { folder: root, manifest, files, errors, notPackaged, totalBytes };
}

/** Media formats that are already compressed are stored as-is. */
const STORED_EXTENSIONS = new Set(["png", "jpg", "jpeg", "mp4"]);

export function defaultOutputPath(report: FolderReport): string {
  const id = report.manifest?.id ?? "lesson";
  return join(dirname(report.folder), "build", `${id}${PACKAGE_EXTENSION}`);
}

/** Pack a folder that has already passed checkLessonFolder with no errors. */
export function packLessonFolder(report: FolderReport, outPath: string, rules: PackageRules = PACKAGE_RULES): number {
  if (report.errors.length > 0) throw new Error("cannot pack a lesson folder that has errors");
  // Manifest first, then everything else in sorted order: deterministic.
  const ordered = [...report.files].sort((a, b) =>
    a.path === rules.manifestName ? -1 : b.path === rules.manifestName ? 1 : a.path < b.path ? -1 : 1,
  );
  const size = writeZip(
    outPath,
    ordered.map((f) => ({
      path: f.path,
      data: readFileSync(f.absPath),
      compress: !STORED_EXTENSIONS.has(extensionOf(f.path)),
    })),
  );
  if (size > rules.maxArchiveBytes) {
    rmSync(outPath, { force: true });
    throw new Error(`package is ${size} bytes (max ${rules.maxArchiveBytes})`);
  }
  return size;
}
