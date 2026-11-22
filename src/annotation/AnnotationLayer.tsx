import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from "react";
import { STAGE_HEIGHT, STAGE_WIDTH } from "../presentation/stageGeometry.ts";
import { appendPoint, clientToStagePoint, PEN_WIDTH, strokePath, type Point, type Stroke } from "./strokes.ts";

interface AnnotationLayerProps {
  /** Finished strokes to show (already filtered to the current topic). */
  readonly strokes: readonly Stroke[];
  /** Drawing mode: the layer captures the pointer and shows an indicator. */
  readonly active: boolean;
  readonly onStroke: (stroke: Stroke) => void;
}

interface LiveStroke {
  readonly pointerId: number;
  readonly points: Point[];
}

/**
 * Transparent drawing layer over the lesson. It lives inside the scaled
 * 1920×1080 stage and uses the same viewBox, so strokes stay aligned with
 * the content at any window size and in fullscreen.
 *
 * Pointer Events handle mouse, trackpad and (later) stylus input alike.
 * The stroke in progress is drawn by updating one path element directly,
 * without re-rendering React on every pointer move; it is handed to the
 * parent when the pointer is released.
 */
export function AnnotationLayer({ strokes, active, onStroke }: AnnotationLayerProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const liveRef = useRef<SVGPathElement>(null);
  const live = useRef<LiveStroke | null>(null);
  const onStrokeRef = useRef(onStroke);
  onStrokeRef.current = onStroke;

  const toStage = (clientX: number, clientY: number): Point => {
    const rect = svgRef.current?.getBoundingClientRect();
    return rect ? clientToStagePoint(rect, clientX, clientY) : [0, 0];
  };

  const redraw = () => {
    liveRef.current?.setAttribute("d", live.current ? strokePath(live.current.points) : "");
  };

  const finish = () => {
    const stroke = live.current;
    live.current = null;
    redraw();
    if (stroke && stroke.points.length > 0) onStrokeRef.current({ points: stroke.points });
  };

  // Leaving drawing mode mid-stroke keeps what was drawn so far.
  useEffect(() => {
    if (!active) finish();
  }, [active]);

  const onPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    // Primary button / pen tip / touch only; one stroke at a time.
    if (!active || e.button !== 0 || live.current) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    live.current = { pointerId: e.pointerId, points: [toStage(e.clientX, e.clientY)] };
    redraw();
  };

  const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const stroke = live.current;
    if (!stroke || e.pointerId !== stroke.pointerId) return;
    // Coalesced events give every sample the hardware delivered: smoother lines.
    const samples = e.nativeEvent.getCoalescedEvents?.() ?? [];
    const events = samples.length > 0 ? samples : [e.nativeEvent];
    let changed = false;
    for (const sample of events) {
      changed = appendPoint(stroke.points, toStage(sample.clientX, sample.clientY)) || changed;
    }
    if (changed) redraw();
  };

  const onPointerEnd = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (live.current && e.pointerId === live.current.pointerId) finish();
  };

  return (
    <svg
      ref={svgRef}
      className={`annotation-layer${active ? " is-active" : ""}`}
      viewBox={`0 0 ${STAGE_WIDTH} ${STAGE_HEIGHT}`}
      width={STAGE_WIDTH}
      height={STAGE_HEIGHT}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onLostPointerCapture={onPointerEnd}
      data-testid="annotation-layer"
      aria-hidden="true"
    >
      {active && (
        <rect className="annotation-frame" x="2" y="2" width={STAGE_WIDTH - 4} height={STAGE_HEIGHT - 4} rx="6" />
      )}
      <g className="annotation-strokes" strokeWidth={PEN_WIDTH}>
        {strokes.map((stroke, i) => (
          <path key={i} d={strokePath(stroke.points)} data-testid="annotation-stroke" />
        ))}
        <path ref={liveRef} d="" />
      </g>
    </svg>
  );
}
