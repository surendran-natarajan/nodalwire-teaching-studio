import type { ContentBlock, TeachingStep, Topic } from "../lesson/types.ts";

interface StepViewProps {
  readonly topic: Topic;
  readonly step: TeachingStep;
}

function Block({ block }: { block: ContentBlock }) {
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

/**
 * Renders one teaching step on the logical stage. Pure: output depends only on
 * (topic, step). Text is rendered as React text nodes — lesson content is
 * never interpreted as HTML.
 */
export function StepView({ topic, step }: StepViewProps) {
  return (
    <article className="step-view" data-testid="step-view">
      <header className="step-topic">{topic.title}</header>
      <div className="step-body">
        {step.blocks.map((block, i) => (
          <Block key={i} block={block} />
        ))}
      </div>
    </article>
  );
}
