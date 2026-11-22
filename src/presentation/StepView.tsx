import {
  isVisualBlock,
  type SceneBlock,
  type TeachingStep,
  type TextBlock,
  type Topic,
  type VisualBlock,
} from "../lesson/types.ts";
import type { LessonResources, StepEntry } from "./resources.ts";
import { SceneView } from "./SceneView.tsx";
import { VideoView } from "./VideoView.tsx";

interface StepViewProps {
  readonly topic: Topic;
  readonly step: TeachingStep;
  /** The step before this one in the same topic, if any. */
  readonly previousStep: TeachingStep | null;
  readonly entry: StepEntry;
  readonly replayNonce: number;
  readonly mediaToggleNonce: number;
  readonly resources: LessonResources;
  /** Scene src → managed element ids (computed once per lesson). */
  readonly managedBySrc: ReadonlyMap<string, readonly string[]>;
}

const NO_IDS: readonly string[] = [];

function TextBlockView({ block }: { block: TextBlock }) {
  switch (block.type) {
    case "heading":
      return <h2 className="block-heading">{block.text}</h2>;
    case "paragraph":
      return <p className="block-paragraph">{block.text}</p>;
    case "bullets": {
      const emphasis = new Set(block.emphasis ?? []);
      return (
        <ul className={`block-bullets${emphasis.size > 0 ? " has-emphasis" : ""}`}>
          {block.items.map((item, i) => (
            <li key={i} className={emphasis.has(i) ? "is-emphasised" : undefined}>
              {item}
            </li>
          ))}
        </ul>
      );
    }
  }
}

function sceneOf(step: TeachingStep | null): SceneBlock | null {
  const visual = step?.blocks.find(isVisualBlock);
  return visual?.type === "scene" ? visual : null;
}

/**
 * Renders one teaching step on the logical stage. Text is rendered as React
 * text nodes; lesson content is never interpreted as HTML.
 */
export function StepView({
  topic,
  step,
  previousStep,
  entry,
  replayNonce,
  mediaToggleNonce,
  resources,
  managedBySrc,
}: StepViewProps) {
  const visual = step.blocks.find(isVisualBlock);
  const textBlocks = step.blocks.filter((b): b is TextBlock => !isVisualBlock(b));

  const renderVisual = (block: VisualBlock) => {
    switch (block.type) {
      case "scene": {
        const previous = sceneOf(previousStep);
        return (
          <SceneView
            // Same file in consecutive steps → same component → animated transitions.
            key={`scene:${block.src}`}
            source={resources.scenes.get(block.src)}
            managed={managedBySrc.get(block.src) ?? NO_IDS}
            block={block}
            previous={previous?.src === block.src ? previous : null}
            entry={entry}
            replayNonce={replayNonce}
          />
        );
      }
      case "image":
        return (
          <img
            key={`image:${block.src}`}
            className="block-image"
            src={resources.assetUrl(block.src)}
            alt={block.alt ?? ""}
            style={{ objectFit: block.fit ?? "contain" }}
            draggable={false}
            data-testid="image"
          />
        );
      case "video":
        return (
          <VideoView
            // A fresh player for every step: playback always restarts.
            key={`video:${topic.id}/${step.id}`}
            block={block}
            url={resources.assetUrl(block.src)}
            replayNonce={replayNonce}
            toggleNonce={mediaToggleNonce}
          />
        );
    }
  };

  const split = step.layout === "split" && visual !== undefined;

  return (
    <article className={`step-view layout-${split ? "split" : "stack"}`} data-testid="step-view">
      <header className="step-topic">{topic.title}</header>
      {split ? (
        <div className="step-body">
          <div className="split-text">
            {textBlocks.map((block, i) => (
              <TextBlockView key={i} block={block} />
            ))}
          </div>
          <div className="block-visual">{renderVisual(visual)}</div>
        </div>
      ) : (
        <div className="step-body">
          {step.blocks.map((block, i) =>
            isVisualBlock(block) ? (
              <div className="block-visual" key="visual">
                {renderVisual(block)}
              </div>
            ) : (
              <TextBlockView key={i} block={block} />
            ),
          )}
        </div>
      )}
    </article>
  );
}
