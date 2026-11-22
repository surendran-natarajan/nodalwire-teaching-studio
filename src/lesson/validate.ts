import {
  SUPPORTED_FORMAT_VERSION,
  type ContentBlock,
  type LessonManifest,
  type TeachingStep,
  type Topic,
} from "./types.ts";

/**
 * Structural validator for lesson manifests.
 *
 * Every lesson — bundled sample or (from Phase 2) an imported .nwlesson
 * package — must pass through parseLessonManifest() before it reaches the UI.
 * The validator is hand-written (no schema library) to keep dependencies
 * minimal, and it builds a fresh object so unknown keys never leak through.
 */

export class LessonValidationError extends Error {
  readonly issues: readonly string[];

  constructor(issues: readonly string[]) {
    super(`Invalid lesson manifest:\n- ${issues.join("\n- ")}`);
    this.name = "LessonValidationError";
    this.issues = issues;
  }
}

/** Conservative limits so a malformed manifest cannot exhaust the UI. */
export const MANIFEST_LIMITS = {
  maxTopics: 200,
  maxStepsPerTopic: 200,
  maxBlocksPerStep: 50,
  maxBulletItems: 50,
  maxTextLength: 2000,
  maxIdLength: 100,
} as const;

const ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

type Issues = string[];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(
  obj: Record<string, unknown>,
  key: string,
  path: string,
  issues: Issues,
): string {
  const value = obj[key];
  if (typeof value !== "string" || value.trim() === "") {
    issues.push(`${path}.${key} must be a non-empty string`);
    return "";
  }
  if (value.length > MANIFEST_LIMITS.maxTextLength) {
    issues.push(`${path}.${key} exceeds ${MANIFEST_LIMITS.maxTextLength} characters`);
  }
  return value;
}

function readId(obj: Record<string, unknown>, path: string, issues: Issues): string {
  const id = readString(obj, "id", path, issues);
  if (id && (!ID_PATTERN.test(id) || id.length > MANIFEST_LIMITS.maxIdLength)) {
    issues.push(
      `${path}.id "${id}" must be lowercase letters, digits and hyphens (max ${MANIFEST_LIMITS.maxIdLength})`,
    );
  }
  return id;
}

function readArray(
  obj: Record<string, unknown>,
  key: string,
  path: string,
  max: number,
  issues: Issues,
): unknown[] {
  const value = obj[key];
  if (!Array.isArray(value) || value.length === 0) {
    issues.push(`${path}.${key} must be a non-empty array`);
    return [];
  }
  if (value.length > max) {
    issues.push(`${path}.${key} has ${value.length} entries (max ${max})`);
    return [];
  }
  return value;
}

function parseBlock(raw: unknown, path: string, issues: Issues): ContentBlock | null {
  if (!isRecord(raw)) {
    issues.push(`${path} must be an object`);
    return null;
  }
  switch (raw.type) {
    case "heading":
      return { type: "heading", text: readString(raw, "text", path, issues) };
    case "paragraph":
      return { type: "paragraph", text: readString(raw, "text", path, issues) };
    case "bullets": {
      const rawItems = readArray(raw, "items", path, MANIFEST_LIMITS.maxBulletItems, issues);
      const items = rawItems.map((item, i) => {
        if (typeof item !== "string" || item.trim() === "") {
          issues.push(`${path}.items[${i}] must be a non-empty string`);
          return "";
        }
        if (item.length > MANIFEST_LIMITS.maxTextLength) {
          issues.push(`${path}.items[${i}] exceeds ${MANIFEST_LIMITS.maxTextLength} characters`);
        }
        return item;
      });
      if (raw.emphasis === undefined) return { type: "bullets", items };
      const emphasis: number[] = [];
      if (!Array.isArray(raw.emphasis)) {
        issues.push(`${path}.emphasis must be an array of item indices`);
      } else {
        raw.emphasis.forEach((idx, i) => {
          if (!Number.isInteger(idx) || (idx as number) < 0 || (idx as number) >= items.length) {
            issues.push(`${path}.emphasis[${i}] must be a valid index into items`);
          } else {
            emphasis.push(idx as number);
          }
        });
      }
      return { type: "bullets", items, emphasis };
    }
    default:
      issues.push(`${path}.type "${String(raw.type)}" is not a supported block type`);
      return null;
  }
}

function parseStep(raw: unknown, path: string, issues: Issues): TeachingStep | null {
  if (!isRecord(raw)) {
    issues.push(`${path} must be an object`);
    return null;
  }
  const id = readId(raw, path, issues);
  const title = readString(raw, "title", path, issues);
  const blocks = readArray(raw, "blocks", path, MANIFEST_LIMITS.maxBlocksPerStep, issues)
    .map((b, i) => parseBlock(b, `${path}.blocks[${i}]`, issues))
    .filter((b): b is ContentBlock => b !== null);
  return { id, title, blocks };
}

function parseTopic(raw: unknown, path: string, issues: Issues): Topic | null {
  if (!isRecord(raw)) {
    issues.push(`${path} must be an object`);
    return null;
  }
  const id = readId(raw, path, issues);
  const title = readString(raw, "title", path, issues);
  const steps = readArray(raw, "steps", path, MANIFEST_LIMITS.maxStepsPerTopic, issues)
    .map((s, i) => parseStep(s, `${path}.steps[${i}]`, issues))
    .filter((s): s is TeachingStep => s !== null);

  const seen = new Set<string>();
  for (const step of steps) {
    if (step.id && seen.has(step.id)) issues.push(`${path} has duplicate step id "${step.id}"`);
    seen.add(step.id);
  }
  return { id, title, steps };
}

/**
 * Validate untrusted JSON and return a typed, normalised manifest.
 * Throws LessonValidationError listing every problem found.
 */
export function parseLessonManifest(raw: unknown): LessonManifest {
  const issues: Issues = [];
  if (!isRecord(raw)) throw new LessonValidationError(["manifest must be a JSON object"]);

  if (raw.formatVersion !== SUPPORTED_FORMAT_VERSION) {
    issues.push(
      `formatVersion must be "${SUPPORTED_FORMAT_VERSION}" (got ${JSON.stringify(raw.formatVersion)})`,
    );
  }
  const id = readId(raw, "lesson", issues);
  const title = readString(raw, "title", "lesson", issues);
  const version = readString(raw, "version", "lesson", issues);
  const topics = readArray(raw, "topics", "lesson", MANIFEST_LIMITS.maxTopics, issues)
    .map((t, i) => parseTopic(t, `topics[${i}]`, issues))
    .filter((t): t is Topic => t !== null);

  const seen = new Set<string>();
  for (const topic of topics) {
    if (topic.id && seen.has(topic.id)) issues.push(`duplicate topic id "${topic.id}"`);
    seen.add(topic.id);
  }

  if (issues.length > 0) throw new LessonValidationError(issues);
  return { formatVersion: SUPPORTED_FORMAT_VERSION, id, title, version, topics };
}
