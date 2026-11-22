import { describe, expect, it } from "vitest";
import { clientToStage, computeStageFit } from "../src/presentation/stageGeometry.ts";

describe("16:9 stage fitting", () => {
  it("fills an exact 16:9 container without letterboxing", () => {
    expect(computeStageFit(1920, 1080)).toEqual({ scale: 1, offsetX: 0, offsetY: 0, width: 1920, height: 1080 });
  });

  it("pillarboxes a wide container (bars left and right)", () => {
    const fit = computeStageFit(2560, 1080);
    expect(fit.scale).toBe(1);
    expect(fit.offsetX).toBe(320);
    expect(fit.offsetY).toBe(0);
  });

  it("letterboxes a tall container (bars top and bottom)", () => {
    const fit = computeStageFit(960, 1000);
    expect(fit.scale).toBe(0.5);
    expect(fit.width).toBe(960);
    expect(fit.height).toBe(540);
    expect(fit.offsetY).toBe(230);
  });

  it("always preserves the 16:9 aspect ratio", () => {
    for (const [w, h] of [[1440, 860], [800, 460], [3024, 1964], [1280, 720]] as const) {
      const fit = computeStageFit(w, h);
      expect(fit.width / fit.height).toBeCloseTo(16 / 9, 10);
      expect(fit.width).toBeLessThanOrEqual(w);
      expect(fit.height).toBeLessThanOrEqual(h);
    }
  });

  it("handles a zero-size container", () => {
    expect(computeStageFit(0, 500).scale).toBe(0);
  });

  it("maps client coordinates back to logical stage coordinates", () => {
    const fit = computeStageFit(960, 1000);
    expect(clientToStage(fit, { left: 0, top: 230 }, 480, 500)).toEqual({ x: 960, y: 540 });
  });
});
