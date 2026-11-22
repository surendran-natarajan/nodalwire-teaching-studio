import { useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { computeStageFit, STAGE_HEIGHT, STAGE_WIDTH, type StageFit } from "./stageGeometry.ts";

interface StageProps {
  readonly children: ReactNode;
  /**
   * Called on a plain primary-button click on the content. Omit (or pass
   * undefined) to disable — e.g. Phase 4 annotation mode, where clicks draw.
   */
  readonly onContentClick?: (() => void) | undefined;
}

/** Elements that handle clicks themselves and must never trigger navigation. */
const INTERACTIVE_SELECTOR = "a, button, input, select, textarea, video, audio, [data-no-advance]";

/** True for a plain left click on non-interactive stage content. */
export function isAdvanceClick(event: {
  readonly button: number;
  readonly metaKey: boolean;
  readonly ctrlKey: boolean;
  readonly altKey: boolean;
  readonly shiftKey: boolean;
  readonly target: EventTarget | null;
}): boolean {
  if (event.button !== 0) return false;
  // Ctrl+click is a right-click on macOS; leave modified clicks alone.
  if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return false;
  if (event.target instanceof Element && event.target.closest(INTERACTIVE_SELECTOR)) return false;
  return true;
}

/**
 * Letterboxed 16:9 presentation canvas. Children are laid out in fixed
 * 1920×1080 logical pixels and the whole stage is scaled with a CSS transform.
 */
export function Stage({ children, onContentClick }: StageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<StageFit>(() => computeStageFit(0, 0));

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const update = () => setFit(computeStageFit(container.clientWidth, container.clientHeight));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  const handleClick = onContentClick
    ? (event: MouseEvent) => {
        if (isAdvanceClick(event)) onContentClick();
      }
    : undefined;

  return (
    <div className="stage-container" ref={containerRef} data-testid="stage-container">
      <div
        className="stage"
        data-testid="stage"
        onClick={handleClick}
        style={{
          width: STAGE_WIDTH,
          height: STAGE_HEIGHT,
          transform: `translate(${fit.offsetX}px, ${fit.offsetY}px) scale(${fit.scale})`,
          visibility: fit.scale > 0 ? "visible" : "hidden",
        }}
      >
        {children}
      </div>
    </div>
  );
}
