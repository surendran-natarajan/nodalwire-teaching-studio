import { useLayoutEffect, useRef, useState } from "react";
import type { SceneBlock } from "../lesson/types.ts";
import {
  applySceneState,
  fadeInScene,
  prepareScene,
  runAnimations,
  type PreparedScene,
} from "../scene/applyScene.ts";
import { DEFAULT_DURATION_MS, planAnimations, resolveSceneState } from "../scene/sceneState.ts";
import type { StepEntry } from "./resources.ts";

interface SceneViewProps {
  /** Sanitised SVG for block.src (undefined if it could not be loaded). */
  readonly source: SVGSVGElement | undefined;
  /** Ids the Studio controls in this scene (see managedElementIds). */
  readonly managed: readonly string[];
  readonly block: SceneBlock;
  /** The previous step's scene block if it shows the same file, else null. */
  readonly previous: SceneBlock | null;
  readonly entry: StepEntry;
  /** Changes when the presenter replays the step. */
  readonly replayNonce: number;
}

/**
 * Shows one SVG scene. The component stays mounted while consecutive steps
 * use the same file (StepView keys it by src), so element states can
 * animate from one step to the next.
 *
 * Every effect run first applies the step's resting state, then (only when
 * advancing by one step, or replaying) animates towards it. Cancelling an
 * animation therefore always leaves the exact step state on screen.
 */
export function SceneView({ source, managed, block, previous, entry, replayNonce }: SceneViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [prepared, setPrepared] = useState<PreparedScene | null>(null);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container || !source) return;
    const scene = prepareScene(document, source, managed);
    container.replaceChildren(scene.svg);
    setPrepared(scene);
    return () => {
      container.replaceChildren();
      setPrepared(null);
    };
  }, [source, managed]);

  useLayoutEffect(() => {
    if (!prepared) return;
    const target = resolveSceneState(block, managed);
    applySceneState(prepared, target);

    if (entry === "snap") return;
    const from = previous ? resolveSceneState(previous, managed) : null;
    if (!from) {
      return entry === "replay" ? fadeInScene(prepared, block.duration ?? DEFAULT_DURATION_MS) : undefined;
    }
    const plans = planAnimations(from, target, block, (id) => prepared.authoredOpacity.get(id) ?? 1);
    return runAnimations(prepared, plans);
  }, [prepared, managed, block, previous, entry, replayNonce]);

  if (!source) {
    return (
      <div className="scene scene-missing" data-testid="scene-missing">
        Scene not available: {block.src}
      </div>
    );
  }
  return <div className="scene" ref={containerRef} data-testid="scene" data-src={block.src} />;
}
