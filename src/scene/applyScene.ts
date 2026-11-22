import { SVG_NS } from "./sanitizeSvg.ts";
import {
  EASING,
  isIdentity,
  transformString,
  type ElementAnimation,
  type ElementState,
  type SceneState,
} from "./sceneState.ts";

/**
 * DOM side of the scene engine: prepares a sanitised SVG for display, applies
 * a step's resting state as inline styles, and runs planned animations with
 * the Web Animations API. Animations never use `fill`, so when one finishes
 * or is cancelled the element shows exactly the applied resting state.
 */

export const HIGHLIGHT_FILTER_ID = "nw-highlight";

export interface PreparedScene {
  readonly svg: SVGSVGElement;
  /** Managed element id → element. */
  readonly elements: ReadonlyMap<string, SVGGraphicsElement>;
  /** Managed element id → opacity drawn in the SVG. */
  readonly authoredOpacity: ReadonlyMap<string, number>;
}

function svgEl<K extends keyof SVGElementTagNameMap>(doc: Document, name: K): SVGElementTagNameMap[K] {
  return doc.createElementNS(SVG_NS, name);
}

/** Glow filter used for highlighting; its colour follows the theme accent. */
function addHighlightFilter(doc: Document, svg: SVGSVGElement): void {
  const defs = svgEl(doc, "defs");
  const filter = svgEl(doc, "filter");
  filter.setAttribute("id", HIGHLIGHT_FILTER_ID);
  filter.setAttribute("x", "-50%");
  filter.setAttribute("y", "-50%");
  filter.setAttribute("width", "200%");
  filter.setAttribute("height", "200%");
  const blur = svgEl(doc, "feGaussianBlur");
  blur.setAttribute("in", "SourceAlpha");
  blur.setAttribute("stdDeviation", "7");
  blur.setAttribute("result", "blur");
  const flood = svgEl(doc, "feFlood");
  flood.setAttribute("class", "nw-highlight-color");
  flood.setAttribute("result", "color");
  const composite = svgEl(doc, "feComposite");
  composite.setAttribute("in", "color");
  composite.setAttribute("in2", "blur");
  composite.setAttribute("operator", "in");
  composite.setAttribute("result", "glow");
  const merge = svgEl(doc, "feMerge");
  for (const input of ["glow", "glow", "SourceGraphic"]) {
    const node = svgEl(doc, "feMergeNode");
    node.setAttribute("in", input);
    merge.append(node);
  }
  filter.append(blur, flood, composite, merge);
  defs.append(filter);
  svg.prepend(defs);
}

/**
 * Clone a sanitised SVG into `doc` and prepare the managed elements:
 * - an element's own transform attribute moves to a new wrapper <g>, so the
 *   Studio's CSS transform composes with the author's positioning;
 * - transforms rotate/scale around the element's centre.
 */
export function prepareScene(doc: Document, source: SVGSVGElement, managed: readonly string[]): PreparedScene {
  const svg = doc.importNode(source, true) as SVGSVGElement;
  svg.setAttribute("width", "100%");
  svg.setAttribute("height", "100%");
  svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
  svg.classList.add("nw-scene-svg");
  addHighlightFilter(doc, svg);

  const byId = new Map<string, Element>();
  for (const el of svg.querySelectorAll("[id]")) {
    if (!byId.has(el.id)) byId.set(el.id, el);
  }

  const elements = new Map<string, SVGGraphicsElement>();
  const authoredOpacity = new Map<string, number>();
  for (const id of managed) {
    const el = byId.get(id) as SVGGraphicsElement | undefined;
    if (!el) continue;
    const own = el.getAttribute("transform");
    if (own) {
      const wrapper = svgEl(doc, "g");
      wrapper.setAttribute("transform", own);
      el.removeAttribute("transform");
      el.replaceWith(wrapper);
      wrapper.append(el);
    }
    el.style.setProperty("transform-box", "fill-box");
    el.style.setProperty("transform-origin", "center");
    const drawn = Number.parseFloat(el.getAttribute("opacity") ?? "1");
    authoredOpacity.set(id, Number.isFinite(drawn) ? drawn : 1);
    elements.set(id, el);
  }
  return { svg, elements, authoredOpacity };
}

function applyElement(el: SVGGraphicsElement, s: ElementState): void {
  el.style.transform = isIdentity(s) ? "" : transformString(s);
  if (s.visible) {
    el.style.visibility = "";
    el.style.opacity = s.opacity === null ? "" : String(s.opacity);
  } else {
    el.style.visibility = "hidden";
    el.style.opacity = "0";
  }
  if (s.highlight) el.setAttribute("filter", `url(#${HIGHLIGHT_FILTER_ID})`);
  else el.removeAttribute("filter");
}

/** Apply a step's resting state to every managed element. */
export function applySceneState(scene: PreparedScene, state: SceneState): void {
  for (const [id, s] of state) {
    const el = scene.elements.get(id);
    if (el) applyElement(el, s);
  }
}

function prefersReducedMotion(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Run planned animations. Returns a function that cancels all of them. */
export function runAnimations(scene: PreparedScene, plans: readonly ElementAnimation[]): () => void {
  if (prefersReducedMotion()) return () => {};
  const running: Animation[] = [];
  for (const plan of plans) {
    const el = scene.elements.get(plan.id);
    if (el && typeof el.animate === "function") {
      running.push(el.animate(plan.keyframes, { duration: plan.duration, easing: EASING }));
    }
  }
  return () => running.forEach((a) => a.cancel());
}

/** Fade the whole scene in (used to replay a step that has no predecessor). */
export function fadeInScene(scene: PreparedScene, duration: number): () => void {
  if (prefersReducedMotion() || typeof scene.svg.animate !== "function") return () => {};
  const animation = scene.svg.animate([{ opacity: 0 }, { opacity: 1 }], { duration });
  return () => animation.cancel();
}
