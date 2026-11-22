import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { computeStageFit, STAGE_HEIGHT, STAGE_WIDTH, type StageFit } from "./stageGeometry";

interface StageProps {
  readonly children: ReactNode;
}

/**
 * Letterboxed 16:9 presentation canvas. Children are laid out in fixed
 * 1920×1080 logical pixels and the whole stage is scaled with a CSS transform.
 */
export function Stage({ children }: StageProps) {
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

  return (
    <div className="stage-container" ref={containerRef} data-testid="stage-container">
      <div
        className="stage"
        data-testid="stage"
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
