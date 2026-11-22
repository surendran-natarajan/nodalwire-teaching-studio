/**
 * SVG sanitiser — the security boundary for lesson scenes.
 *
 * Scenes are inserted into the page (not shown via <img>) so their elements
 * can be animated by id. Before that, the SVG is parsed as XML and rebuilt
 * from an allow-list: only drawing elements and presentation attributes
 * survive. Scripts, event handlers, <style>, <foreignObject>, <image>,
 * external references and anything unknown are removed. The result is a
 * detached DOM tree; callers insert it with importNode(), never as a string.
 */

const SVG_NS = "http://www.w3.org/2000/svg";
const XLINK_NS = "http://www.w3.org/1999/xlink";

const ALLOWED_ELEMENTS = new Set(
  [
    "svg", "g", "defs", "symbol", "use", "title", "desc",
    "rect", "circle", "ellipse", "line", "polyline", "polygon", "path",
    "text", "tspan", "textPath",
    "linearGradient", "radialGradient", "stop", "clipPath", "mask", "pattern", "marker",
    "filter", "feGaussianBlur", "feOffset", "feFlood", "feComposite", "feMerge", "feMergeNode",
    "feDropShadow", "feColorMatrix", "feBlend", "feMorphology",
  ].map((n) => n.toLowerCase()),
);

const ALLOWED_ATTRIBUTES = new Set(
  [
    "id", "class", "style", "transform", "viewBox", "preserveAspectRatio", "xmlns", "xmlns:xlink", "version",
    "x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "fx", "fy", "width", "height",
    "d", "points", "pathLength",
    "fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-opacity", "stroke-linecap",
    "stroke-linejoin", "stroke-dasharray", "stroke-dashoffset", "stroke-miterlimit", "opacity",
    "visibility", "display", "vector-effect", "paint-order", "color",
    "font-family", "font-size", "font-weight", "font-style", "text-anchor", "dominant-baseline",
    "alignment-baseline", "letter-spacing", "word-spacing", "dx", "dy", "rotate", "textLength",
    "lengthAdjust", "startOffset", "method", "spacing", "side",
    "offset", "stop-color", "stop-opacity", "gradientUnits", "gradientTransform", "spreadMethod",
    "clip-path", "clip-rule", "clipPathUnits", "mask", "maskUnits", "maskContentUnits",
    "marker-start", "marker-mid", "marker-end", "markerWidth", "markerHeight", "markerUnits",
    "refX", "refY", "orient", "patternUnits", "patternContentUnits", "patternTransform",
    "filter", "filterUnits", "primitiveUnits", "in", "in2", "result", "stdDeviation",
    "flood-color", "flood-opacity", "operator", "k1", "k2", "k3", "k4", "mode", "values", "type", "radius",
    "href", "xlink:href",
  ].map((n) => n.toLowerCase()),
);

const UNSAFE_VALUE = /javascript:|expression\s*\(|@import|behavior\s*:|-moz-binding/i;
/** url(...) that does not point at a local #id. */
const EXTERNAL_URL = /url\(\s*["']?\s*(?!#)/i;

export class SvgSanitizeError extends Error {
  override name = "SvgSanitizeError";
}

function cleanAttributes(el: Element): void {
  for (const attr of [...el.attributes]) {
    const name = attr.name.toLowerCase();
    const value = attr.value;
    const isHref = name === "href" || name === "xlink:href";
    const keep =
      ALLOWED_ATTRIBUTES.has(name) &&
      !name.startsWith("on") &&
      !UNSAFE_VALUE.test(value) &&
      !EXTERNAL_URL.test(value) &&
      (!isHref || value.trim().startsWith("#"));
    if (!keep) el.removeAttributeNode(attr);
  }
}

function cleanTree(el: Element): void {
  for (const child of [...el.children]) {
    if (child.namespaceURI !== SVG_NS || !ALLOWED_ELEMENTS.has(child.localName.toLowerCase())) {
      child.remove();
    } else {
      cleanAttributes(child);
      cleanTree(child);
    }
  }
  // Drop comments and processing instructions; keep text (for <text>).
  for (const node of [...el.childNodes]) {
    if (node.nodeType !== 1 && node.nodeType !== 3) node.remove();
  }
}

/** Parse and sanitise SVG text. Throws SvgSanitizeError if it is not SVG. */
export function sanitizeSvg(text: string): SVGSVGElement {
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw new SvgSanitizeError("DOCTYPE/ENTITY declarations are not allowed");
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  const root = doc.documentElement;
  if (doc.getElementsByTagName("parsererror").length > 0 || root.namespaceURI !== SVG_NS || root.localName !== "svg") {
    throw new SvgSanitizeError("not a valid SVG document");
  }
  cleanAttributes(root);
  cleanTree(root);
  return root as unknown as SVGSVGElement;
}

/** Namespace for href attributes that callers may need to inspect. */
export { SVG_NS, XLINK_NS };
