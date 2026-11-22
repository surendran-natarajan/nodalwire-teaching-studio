import type { LessonManifest } from "../lesson/types.ts";

interface TopicSidebarProps {
  readonly lesson: LessonManifest;
  readonly activeTopicIndex: number;
  readonly onSelectTopic: (topicIndex: number) => void;
}

export function TopicSidebar({ lesson, activeTopicIndex, onSelectTopic }: TopicSidebarProps) {
  return (
    <nav className="sidebar" aria-label="Topics" data-testid="sidebar">
      <div className="sidebar-title" title={lesson.title}>
        {lesson.title}
      </div>
      <ol className="sidebar-topics">
        {lesson.topics.map((topic, i) => (
          <li key={topic.id}>
            <button
              type="button"
              className={i === activeTopicIndex ? "is-active" : undefined}
              aria-current={i === activeTopicIndex ? "true" : undefined}
              // Keep keyboard focus on the window so arrow keys keep navigating.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onSelectTopic(i)}
            >
              <span className="sidebar-index">{i + 1}</span>
              <span className="sidebar-label">{topic.title}</span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
