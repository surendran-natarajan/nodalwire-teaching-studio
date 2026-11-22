/**
 * The presentation is authored against a fixed 16:9 logical canvas. It is
 * scaled uniformly to fit the available area and letterboxed — never
 * stretched or clipped. Later layers (SVG scenes, annotations) use these same
 * logical coordinates, so they stay aligned at any window size.
 */
export const STAGE_WIDTH = 1920;
export const STAGE_HEIGHT = 1080;

export interface StageFit {
  /** Uniform scale from logical stage pixels to CSS pixels. */
  readonly scale: number;
  /** Offset of the stage inside its container (letterbox bars). */
  readonly offsetX: number;
  readonly offsetY: number;
  readonly width: number;
  readonly height: number;
}

export function computeStageFit(containerWidth: number, containerHeight: number): StageFit {
  if (!(containerWidth > 0) || !(containerHeight > 0)) {
    return { scale: 0, offsetX: 0, offsetY: 0, width: 0, height: 0 };
  }
  const scale = Math.min(containerWidth / STAGE_WIDTH, containerHeight / STAGE_HEIGHT);
  const width = STAGE_WIDTH * scale;
  const height = STAGE_HEIGHT * scale;
  return {
    scale,
    offsetX: (containerWidth - width) / 2,
    offsetY: (containerHeight - height) / 2,
    width,
    height,
  };
}

/**
 * Convert a client (CSS pixel) point to logical stage coordinates.
 * Provided now because the Phase 4 annotation layer depends on it.
 */
export function clientToStage(
  fit: StageFit,
  stageRect: { readonly left: number; readonly top: number },
  clientX: number,
  clientY: number,
): { x: number; y: number } {
  if (fit.scale === 0) return { x: 0, y: 0 };
  return {
    x: (clientX - stageRect.left) / fit.scale,
    y: (clientY - stageRect.top) / fit.scale,
  };
}
