import rulesJson from "../../spec/package-rules.json" with { type: "json" };

/**
 * NodalWire Lesson Package rules (v1.0).
 *
 * The values live in spec/package-rules.json, which the Rust shell also
 * reads. The path check below mirrors `check_entry_path` in
 * src-tauri/src/package.rs. Both are tested against the same fixture file
 * (tests/fixtures/package-paths.json), so the two cannot drift apart.
 */
export interface PackageRules {
  readonly manifestName: string;
  readonly allowedRootDirs: readonly string[];
  readonly allowedExtensions: Readonly<Record<string, string>>;
  readonly ignoredNames: readonly string[];
  readonly maxArchiveBytes: number;
  readonly maxTotalUncompressedBytes: number;
  readonly maxEntryBytes: number;
  readonly maxManifestBytes: number;
  readonly maxEntries: number;
  readonly maxCompressionRatio: number;
  readonly compressionRatioMinBytes: number;
  readonly maxPathLength: number;
  readonly maxPathDepth: number;
}

export const PACKAGE_RULES: PackageRules = rulesJson;

/** File extension used for lesson packages. */
export const PACKAGE_EXTENSION = ".nwlesson";

const SEGMENT_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

/** True if any path segment is OS metadata that is skipped, not rejected. */
export function isIgnoredPath(path: string, rules: PackageRules = PACKAGE_RULES): boolean {
  return path.split("/").some((segment) => rules.ignoredNames.includes(segment));
}

/** Lower-cased extension without the dot, or "" if there is none. */
export function extensionOf(path: string): string {
  const name = path.slice(path.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

/**
 * Check a file path inside a package (forward slashes, relative).
 * Returns null if allowed, otherwise a human-readable reason.
 */
export function checkEntryPath(path: string, rules: PackageRules = PACKAGE_RULES): string | null {
  if (path.length === 0) return "empty path";
  if (path.length > rules.maxPathLength) return `path longer than ${rules.maxPathLength} characters`;

  const segments = path.split("/");
  if (segments.length > rules.maxPathDepth) return `path deeper than ${rules.maxPathDepth} levels`;
  for (const segment of segments) {
    if (!SEGMENT_PATTERN.test(segment)) {
      return segment === ""
        ? "absolute path, empty segment or trailing slash"
        : `"${segment}" is not allowed: use letters, digits, ".", "_" and "-", not starting with "."`;
    }
  }

  if (segments.length === 1) {
    return path === rules.manifestName
      ? null
      : `only ${rules.manifestName} may be at the top level; put assets in ${rules.allowedRootDirs.join("/, ")}/`;
  }

  const root = segments[0]!;
  if (!rules.allowedRootDirs.includes(root)) {
    return `"${root}/" is not an allowed folder (allowed: ${rules.allowedRootDirs.join(", ")})`;
  }
  const ext = extensionOf(path);
  if (!(ext in rules.allowedExtensions)) {
    return `".${ext || "(none)"}" files are not allowed (allowed: ${Object.keys(rules.allowedExtensions).join(", ")})`;
  }
  return null;
}

/**
 * Check that a file's first bytes match its extension, so a renamed file
 * (for example an HTML page saved as .png) is rejected.
 */
export function checkMagicBytes(path: string, head: Uint8Array): string | null {
  const ext = extensionOf(path);
  const starts = (...bytes: number[]) => bytes.every((b, i) => head[i] === b);
  switch (ext) {
    case "png":
      return starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a) ? null : "not a PNG file";
    case "jpg":
    case "jpeg":
      return starts(0xff, 0xd8, 0xff) ? null : "not a JPEG file";
    case "mp4":
      // ISO base media: bytes 4..8 are "ftyp".
      return head[4] === 0x66 && head[5] === 0x74 && head[6] === 0x79 && head[7] === 0x70
        ? null
        : "not an MP4 file";
    case "svg": {
      const text = new TextDecoder("utf-8", { fatal: false }).decode(head);
      return /^﻿?\s*</.test(text) ? null : "not an SVG (XML) file";
    }
    default:
      return null;
  }
}
