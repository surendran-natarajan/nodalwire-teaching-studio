import {
  SUPPORTED_FORMAT_VERSION,
  isVisualBlock,
  type ContentBlock,
  type ImageBlock,
  type LessonManifest,
  type SceneBlock,
  type SceneElementState,
  type SceneMotion,
  type StepLayout,
  type TeachingStep,
  type Topic,
  type VideoBlock,
} from "./types.ts";
import { checkEntryPath, extensionOf } from "./packageRules.ts";

/**
 * Structural validator for lesson manifests.
 *
 * Every lesson must pass through parseLessonManifest() before it reaches the
 * UI; the `nwlesson` CLI uses the same function. It is hand-written (no
 * schema library) and builds a fresh object, so unknown keys never leak
 * through. Every problem is collected and reported at once.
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
  maxSceneRefs: 200,
  maxMotions: 20,
  maxWaypoints: 20,
  maxDurationMs: 20_000,
  maxOffset: 100_000,
  maxScale: 20,
  maxRotate: 3600,
  maxVideoSeconds: 86_400,
} as const;

const ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;
/** SVG element ids that steps may refer to. */
const ELEMENT_ID_PATTERN = /^[A-Za-z_][A-Za-z0-9_.-]*$/;

const SRC_KINDS = {
  scene: { folder: "scenes", extensions: ["svg"] },
  image: { folder: "images", extensions: ["png", "jpg", "jpeg"] },
  video: { folder: "videos", extensions: ["mp4"] },
} as const;

type Issues = string[];

interface Ctx {
  readonly issues: Issues;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(obj: Record<string, unknown>, key: string, path: string, issues: Issues): string {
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

function readOptionalString(obj: Record<string, unknown>, key: string, path: string, issues: Issues): string | undefined {
  return obj[key] === undefined ? undefined : readString(obj, key, path, issues);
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

function readArray(obj: Record<string, unknown>, key: string, path: string, max: number, issues: Issues): unknown[] {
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

function readNumber(
  obj: Record<string, unknown>,
  key: string,
  path: string,
  min: number,
  max: number,
  issues: Issues,
): number | undefined {
  const value = obj[key];
  if (value === undefined) return undefined;
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
    issues.push(`${path}.${key} must be a number from ${min} to ${max}`);
    return undefined;
  }
  return value;
}

function readBoolean(obj: Record<string, unknown>, key: string, path: string, issues: Issues): boolean | undefined {
  const value = obj[key];
  if (value === undefined) return undefined;
  if (typeof value !== "boolean") {
    issues.push(`${path}.${key} must be true or false`);
    return undefined;
  }
  return value;
}

function readSrc(obj: Record<string, unknown>, kind: keyof typeof SRC_KINDS, path: string, ctx: Ctx): string {
  const src = readString(obj, "src", path, ctx.issues);
  if (!src) return src;
  const rule = SRC_KINDS[kind];
  const pathProblem = checkEntryPath(src);
  if (pathProblem || !src.startsWith(`${rule.folder}/`) || !(rule.extensions as readonly string[]).includes(extensionOf(src))) {
    ctx.issues.push(
      `${path}.src "${src}" must be a ${rule.extensions.map((e) => `.${e}`).join("/")} file in ${rule.folder}/`,
    );
  }
  return src;
}

function readElementIds(obj: Record<string, unknown>, key: string, path: string, issues: Issues): string[] | undefined {
  const value = obj[key];
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > MANIFEST_LIMITS.maxSceneRefs) {
    issues.push(`${path}.${key} must be an array of element ids (max ${MANIFEST_LIMITS.maxSceneRefs})`);
    return undefined;
  }
  const ids: string[] = [];
  value.forEach((id, i) => {
    if (typeof id !== "string" || !ELEMENT_ID_PATTERN.test(id)) {
      issues.push(`${path}.${key}[${i}] must be an SVG element id`);
    } else {
      ids.push(id);
    }
  });
  return ids;
}

function parseElementState(raw: unknown, path: string, issues: Issues): SceneElementState | null {
  if (!isRecord(raw)) {
    issues.push(`${path} must be an object`);
    return null;
  }
  const L = MANIFEST_LIMITS;
  const x = readNumber(raw, "x", path, -L.maxOffset, L.maxOffset, issues);
  const y = readNumber(raw, "y", path, -L.maxOffset, L.maxOffset, issues);
  const scale = readNumber(raw, "scale", path, 0, L.maxScale, issues);
  const rotate = readNumber(raw, "rotate", path, -L.maxRotate, L.maxRotate, issues);
  const opacity = readNumber(raw, "opacity", path, 0, 1, issues);
  return {
    ...(x !== undefined && { x }),
    ...(y !== undefined && { y }),
    ...(scale !== undefined && { scale }),
    ...(rotate !== undefined && { rotate }),
    ...(opacity !== undefined && { opacity }),
  };
}

function parseMotion(raw: unknown, path: string, issues: Issues): SceneMotion | null {
  if (!isRecord(raw)) {
    issues.push(`${path} must be an object`);
    return null;
  }
  const target = typeof raw.target === "string" && ELEMENT_ID_PATTERN.test(raw.target) ? raw.target : "";
  if (!target) issues.push(`${path}.target must be an SVG element id`);
  const via: [number, number][] = [];
  if (!Array.isArray(raw.via) || raw.via.length === 0 || raw.via.length > MANIFEST_LIMITS.maxWaypoints) {
    issues.push(`${path}.via must be a list of 1–${MANIFEST_LIMITS.maxWaypoints} [x, y] points`);
  } else {
    raw.via.forEach((point, i) => {
      const ok =
        Array.isArray(point) &&
        point.length === 2 &&
        point.every((n) => typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= MANIFEST_LIMITS.maxOffset);
      if (ok) via.push([point[0] as number, point[1] as number]);
      else issues.push(`${path}.via[${i}] must be an [x, y] pair of numbers`);
    });
  }
  const duration = readNumber(raw, "duration", path, 0, MANIFEST_LIMITS.maxDurationMs, issues);
  return { target, via, ...(duration !== undefined && { duration }) };
}

function parseScene(raw: Record<string, unknown>, path: string, ctx: Ctx): SceneBlock {
  const { issues } = ctx;
  const src = readSrc(raw, "scene", path, ctx);
  const hide = readElementIds(raw, "hide", path, issues);
  const highlight = readElementIds(raw, "highlight", path, issues);

  let transform: Record<string, SceneElementState> | undefined;
  if (raw.transform !== undefined) {
    if (!isRecord(raw.transform) || Object.keys(raw.transform).length > MANIFEST_LIMITS.maxSceneRefs) {
      issues.push(`${path}.transform must be an object of element id → state`);
    } else {
      transform = {};
      for (const [id, state] of Object.entries(raw.transform)) {
        if (!ELEMENT_ID_PATTERN.test(id)) {
          issues.push(`${path}.transform key "${id}" must be an SVG element id`);
          continue;
        }
        const parsed = parseElementState(state, `${path}.transform.${id}`, issues);
        if (parsed) transform[id] = parsed;
      }
    }
  }

  let motion: SceneMotion[] | undefined;
  if (raw.motion !== undefined) {
    if (!Array.isArray(raw.motion) || raw.motion.length > MANIFEST_LIMITS.maxMotions) {
      issues.push(`${path}.motion must be an array (max ${MANIFEST_LIMITS.maxMotions})`);
    } else {
      motion = raw.motion
        .map((m, i) => parseMotion(m, `${path}.motion[${i}]`, issues))
        .filter((m): m is SceneMotion => m !== null);
      const hidden = new Set(hide ?? []);
      for (const m of motion) {
        if (hidden.has(m.target)) issues.push(`${path}: "${m.target}" cannot move while it is hidden`);
      }
    }
  }

  const duration = readNumber(raw, "duration", path, 0, MANIFEST_LIMITS.maxDurationMs, issues);
  return {
    type: "scene",
    src,
    ...(hide && { hide }),
    ...(highlight && { highlight }),
    ...(transform && { transform }),
    ...(motion && { motion }),
    ...(duration !== undefined && { duration }),
  };
}

function parseImage(raw: Record<string, unknown>, path: string, ctx: Ctx): ImageBlock {
  const src = readSrc(raw, "image", path, ctx);
  const alt = readOptionalString(raw, "alt", path, ctx.issues);
  let fit: ImageBlock["fit"];
  if (raw.fit !== undefined) {
    if (raw.fit === "contain" || raw.fit === "cover") fit = raw.fit;
    else ctx.issues.push(`${path}.fit must be "contain" or "cover"`);
  }
  return { type: "image", src, ...(alt !== undefined && { alt }), ...(fit && { fit }) };
}

function parseVideo(raw: Record<string, unknown>, path: string, ctx: Ctx): VideoBlock {
  const { issues } = ctx;
  const src = readSrc(raw, "video", path, ctx);
  const autoplay = readBoolean(raw, "autoplay", path, issues);
  const loop = readBoolean(raw, "loop", path, issues);
  const muted = readBoolean(raw, "muted", path, issues);
  const start = readNumber(raw, "start", path, 0, MANIFEST_LIMITS.maxVideoSeconds, issues);
  const end = readNumber(raw, "end", path, 0, MANIFEST_LIMITS.maxVideoSeconds, issues);
  if (start !== undefined && end !== undefined && end <= start) issues.push(`${path}.end must be after start`);
  return {
    type: "video",
    src,
    ...(autoplay !== undefined && { autoplay }),
    ...(loop !== undefined && { loop }),
    ...(muted !== undefined && { muted }),
    ...(start !== undefined && { start }),
    ...(end !== undefined && { end }),
  };
}

function parseBlock(raw: unknown, path: string, ctx: Ctx): ContentBlock | null {
  const { issues } = ctx;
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
    case "scene":
      return parseScene(raw, path, ctx);
    case "image":
      return parseImage(raw, path, ctx);
    case "video":
      return parseVideo(raw, path, ctx);
    default:
      issues.push(`${path}.type "${String(raw.type)}" is not a supported block type`);
      return null;
  }
}

function parseStep(raw: unknown, path: string, ctx: Ctx): TeachingStep | null {
  const { issues } = ctx;
  if (!isRecord(raw)) {
    issues.push(`${path} must be an object`);
    return null;
  }
  const id = readId(raw, path, issues);
  const title = readString(raw, "title", path, issues);
  let layout: StepLayout = "stack";
  if (raw.layout !== undefined) {
    if (raw.layout === "stack" || raw.layout === "split") layout = raw.layout;
    else issues.push(`${path}.layout must be "stack" or "split"`);
  }
  const blocks = readArray(raw, "blocks", path, MANIFEST_LIMITS.maxBlocksPerStep, issues)
    .map((b, i) => parseBlock(b, `${path}.blocks[${i}]`, ctx))
    .filter((b): b is ContentBlock => b !== null);
  if (blocks.filter(isVisualBlock).length > 1) {
    issues.push(`${path} has more than one scene/image/video block (max 1 per step)`);
  }
  return { id, title, layout, blocks };
}

function parseTopic(raw: unknown, path: string, ctx: Ctx): Topic | null {
  const { issues } = ctx;
  if (!isRecord(raw)) {
    issues.push(`${path} must be an object`);
    return null;
  }
  const id = readId(raw, path, issues);
  const title = readString(raw, "title", path, issues);
  const steps = readArray(raw, "steps", path, MANIFEST_LIMITS.maxStepsPerTopic, issues)
    .map((s, i) => parseStep(s, `${path}.steps[${i}]`, ctx))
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
  const ctx: Ctx = { issues };

  if (raw.formatVersion !== SUPPORTED_FORMAT_VERSION) {
    issues.push(
      `formatVersion must be "${SUPPORTED_FORMAT_VERSION}" (got ${JSON.stringify(raw.formatVersion)})`,
    );
  }
  const id = readId(raw, "lesson", issues);
  const title = readString(raw, "title", "lesson", issues);
  const version = readString(raw, "version", "lesson", issues);
  const topics = readArray(raw, "topics", "lesson", MANIFEST_LIMITS.maxTopics, issues)
    .map((t, i) => parseTopic(t, `topics[${i}]`, ctx))
    .filter((t): t is Topic => t !== null);

  const seen = new Set<string>();
  for (const topic of topics) {
    if (topic.id && seen.has(topic.id)) issues.push(`duplicate topic id "${topic.id}"`);
    seen.add(topic.id);
  }

  if (issues.length > 0) throw new LessonValidationError(issues);
  return { formatVersion: SUPPORTED_FORMAT_VERSION, id, title, version, topics };
}

/** Every block with a src that is missing from the package's file list. */
export function checkFileReferences(lesson: LessonManifest, files: readonly string[]): string[] {
  const present = new Set(files);
  const issues: string[] = [];
  lesson.topics.forEach((topic, t) =>
    topic.steps.forEach((step, s) =>
      step.blocks.forEach((block, b) => {
        if (isVisualBlock(block) && !present.has(block.src)) {
          issues.push(`topics[${t}].steps[${s}].blocks[${b}].src "${block.src}" is not in the package`);
        }
      }),
    ),
  );
  return issues;
}

/** Every scene block in the lesson with its location, for reference checks. */
export function sceneBlocks(lesson: LessonManifest): { readonly path: string; readonly block: SceneBlock }[] {
  const out: { path: string; block: SceneBlock }[] = [];
  lesson.topics.forEach((topic, t) =>
    topic.steps.forEach((step, s) =>
      step.blocks.forEach((block, b) => {
        if (block.type === "scene") out.push({ path: `topics[${t}].steps[${s}].blocks[${b}]`, block });
      }),
    ),
  );
  return out;
}

/** Element ids a scene block refers to. */
export function referencedElementIds(block: SceneBlock): string[] {
  return [
    ...(block.hide ?? []),
    ...(block.highlight ?? []),
    ...Object.keys(block.transform ?? {}),
    ...(block.motion ?? []).map((m) => m.target),
  ];
}
