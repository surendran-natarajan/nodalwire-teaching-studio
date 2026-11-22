import type { MouseEvent } from "react";
import type { Theme } from "../config/theme.ts";
import type { NavAction, NavPosition, ResolvedPosition } from "../navigation/navigation.ts";

interface ControlBarProps {
  readonly position: NavPosition;
  readonly resolved: ResolvedPosition;
  readonly topicCount: number;
  readonly onNavigate: (action: NavAction) => void;
  readonly onToggleSidebar: () => void;
  readonly onToggleFullscreen: () => void;
  readonly onShowShortcuts: () => void;
  readonly annotating: boolean;
  readonly hasAnnotations: boolean;
  readonly onToggleAnnotation: () => void;
  readonly onClearAnnotations: () => void;
  readonly theme: Theme;
  readonly onToggleTheme: () => void;
}

/** Keeps focus on the window so keyboard shortcuts keep working after clicks. */
const keepFocus = (e: MouseEvent) => e.preventDefault();

export function ControlBar({
  position,
  resolved,
  topicCount,
  onNavigate,
  onToggleSidebar,
  onToggleFullscreen,
  onShowShortcuts,
  annotating,
  hasAnnotations,
  onToggleAnnotation,
  onClearAnnotations,
  theme,
  onToggleTheme,
}: ControlBarProps) {
  const stepTotal = resolved.topic.steps.length;
  return (
    <footer className="controls" data-testid="controls">
      <div className="controls-group">
        <button type="button" onMouseDown={keepFocus} onClick={onToggleSidebar} title="Topics (S)">
          ☰
        </button>
      </div>
      <div className="controls-group controls-center">
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={() => onNavigate({ type: "prevStep" })}
          disabled={resolved.isFirstStep}
          title="Previous step (←)"
          aria-label="Previous step"
        >
          ‹
        </button>
        <span className="controls-status" data-testid="position-status">
          Topic {position.topicIndex + 1}/{topicCount} · Step {position.stepIndex + 1}/{stepTotal}
        </span>
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={() => onNavigate({ type: "nextStep" })}
          disabled={resolved.isLastStep}
          title="Next step (→)"
          aria-label="Next step"
        >
          ›
        </button>
        {resolved.isLastStep && !resolved.isLastTopic && (
          <span className="controls-hint">↓ next topic</span>
        )}
      </div>
      <div className="controls-group controls-right">
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={onToggleAnnotation}
          className={annotating ? "is-active" : undefined}
          aria-pressed={annotating}
          title={annotating ? "Stop drawing (I or Esc)" : "Draw on the slide (I)"}
          data-testid="annotate-toggle"
        >
          ✎
        </button>
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={onClearAnnotations}
          disabled={!hasAnnotations}
          title="Clear drawings (C)"
          data-testid="annotate-clear"
        >
          ⌫
        </button>
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={onToggleTheme}
          title={`Switch to ${theme === "dark" ? "light" : "dark"} theme (T)`}
          aria-label="Switch theme"
          data-testid="theme-toggle"
        >
          {theme === "dark" ? "☾" : "☀"}
        </button>
        <button type="button" onMouseDown={keepFocus} onClick={onShowShortcuts} title="Keyboard shortcuts (?)">
          ?
        </button>
        <button type="button" onMouseDown={keepFocus} onClick={onToggleFullscreen} title="Fullscreen (F)">
          ⛶
        </button>
      </div>
    </footer>
  );
}
