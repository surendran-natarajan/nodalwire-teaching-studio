import { describe, expect, it } from "vitest";
import cases from "./fixtures/package-paths.json" with { type: "json" };
import { checkEntryPath, checkMagicBytes, extensionOf, isIgnoredPath } from "../src/lesson/packageRules.ts";

describe("package path rules (shared fixture with the Rust shell)", () => {
  it.each(cases.valid)("accepts %j", (path) => {
    expect(checkEntryPath(path)).toBeNull();
  });
  it.each(cases.invalid)("rejects %j", (path) => {
    expect(checkEntryPath(path)).not.toBeNull();
  });
});

describe("helpers", () => {
  it("extracts lower-case extensions", () => {
    expect(extensionOf("images/A.PNG")).toBe("png");
    expect(extensionOf("scenes/noext")).toBe("");
    expect(extensionOf(".hidden")).toBe("");
  });

  it("ignores macOS metadata", () => {
    expect(isIgnoredPath("__MACOSX/._lesson.json")).toBe(true);
    expect(isIgnoredPath("images/.DS_Store")).toBe(true);
    expect(isIgnoredPath("images/a.png")).toBe(false);
  });

  it("checks file signatures", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const mp4 = new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70]);
    const text = new TextEncoder().encode("<html>");
    expect(checkMagicBytes("images/a.png", png)).toBeNull();
    expect(checkMagicBytes("images/a.png", text)).not.toBeNull();
    expect(checkMagicBytes("images/a.jpg", new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBeNull();
    expect(checkMagicBytes("videos/a.mp4", mp4)).toBeNull();
    expect(checkMagicBytes("videos/a.mp4", png)).not.toBeNull();
    expect(checkMagicBytes("scenes/a.svg", new TextEncoder().encode("﻿  <svg/>"))).toBeNull();
    expect(checkMagicBytes("scenes/a.svg", png)).not.toBeNull();
  });
});
