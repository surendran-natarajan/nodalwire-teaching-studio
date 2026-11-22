import { describe, expect, it } from "vitest";
import { sanitizeSvg, SvgSanitizeError } from "../src/scene/sanitizeSvg.ts";
import { scanSvg } from "../src/scene/svgScan.ts";

const OK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><g id="a"><rect width="10" height="10"/></g><circle id="b" r="2"/></svg>`;

describe("scanSvg (author-facing checks)", () => {
  it("collects ids and the viewBox", () => {
    const scan = scanSvg(OK);
    expect(scan.problems).toEqual([]);
    expect([...scan.ids]).toEqual(["a", "b"]);
    expect(scan.viewBox).toEqual([0, 0, 100, 50]);
  });

  it.each([
    ['<script>alert(1)</script>', /<script>/],
    ['<foreignObject><div/></foreignObject>', /foreignObject/],
    ['<style>body{display:none}</style>', /<style>/],
    ['<image href="x.png"/>', /<image>/],
    ['<rect onclick="x()"/>', /event handler/],
    ['<use href="http://evil/x.svg#a"/>', /links must point inside/],
    ['<rect fill="url(http://evil/p)"/>', /url\(/],
    ['<rect id="nw-highlight"/>', /reserved/],
    ['<rect id="a"/>', /duplicate id "a"/],
  ])("reports %s", (snippet, pattern) => {
    const scan = scanSvg(OK.replace("</svg>", `${snippet}</svg>`));
    expect(scan.problems.join("\n")).toMatch(pattern);
  });

  it("requires a viewBox", () => {
    expect(scanSvg('<svg xmlns="http://www.w3.org/2000/svg"></svg>').problems.join()).toMatch(/viewBox/);
  });
});

describe("sanitizeSvg (security boundary)", () => {
  const dirty = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 10 10" onload="alert(1)">
    <script>alert(1)</script>
    <style>body { display: none }</style>
    <foreignObject><div xmlns="http://www.w3.org/1999/xhtml">x</div></foreignObject>
    <image href="https://evil.example/x.png"/>
    <a href="javascript:alert(1)"><rect id="link"/></a>
    <rect id="r" onclick="alert(1)" fill="url(https://evil.example/p)" style="fill: url(http://x)" stroke="red" data-x="1"/>
    <use id="u1" href="#r"/><use id="u2" xlink:href="https://evil.example/s.svg#a"/>
    <!-- comment -->
    <text id="t">Hello</text>
  </svg>`;

  it("keeps drawing content and removes everything active or external", () => {
    const svg = sanitizeSvg(dirty);
    const markup = new XMLSerializer().serializeToString(svg);
    for (const bad of ["script", "style", "foreignObject", "image", "onload", "onclick", "javascript", "evil.example", "data-x", "comment", "<a "]) {
      expect(markup).not.toContain(bad);
    }
    expect(svg.querySelector("#r")?.getAttribute("stroke")).toBe("red");
    expect(svg.querySelector("#u1")?.getAttribute("href")).toBe("#r");
    expect(svg.querySelector("#u2")?.hasAttribute("xlink:href")).toBe(false);
    expect(svg.querySelector("#t")?.textContent).toBe("Hello");
  });

  it("rejects non-SVG and entity declarations", () => {
    expect(() => sanitizeSvg("<html><body/></html>")).toThrow(SvgSanitizeError);
    expect(() => sanitizeSvg("not xml at all <")).toThrow(SvgSanitizeError);
    expect(() => sanitizeSvg('<!DOCTYPE svg [<!ENTITY x "y">]><svg xmlns="http://www.w3.org/2000/svg"/>')).toThrow(/ENTITY/);
  });
});
