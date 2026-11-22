import { useCallback, useEffect, useState } from "react";
import { brandingConfig, type BrandingConfig } from "./config/branding.ts";
import type { Theme } from "./config/theme.ts";
import type { LessonManifest } from "./lesson/types.ts";
import type { AppCommand } from "./navigation/keyboard.ts";
import { INITIAL_POSITION, navigate, resolvePosition, type NavAction } from "./navigation/navigation.ts";
import { useKeyboardShortcuts } from "./navigation/useKeyboardShortcuts.ts";
import { Stage } from "./presentation/Stage.tsx";
import { StepView } from "./presentation/StepView.tsx";
import { getFullscreen, onFullscreenChange, setFullscreen } from "./shell/fullscreen.ts";
import { onShowShortcutsMenu } from "./shell/menuEvents.ts";
import { Branding } from "./ui/Branding.tsx";
import { ControlBar } from "./ui/ControlBar.tsx";
import { ShortcutsPanel } from "./ui/ShortcutsPanel.tsx";
import { TopicSidebar } from "./ui/TopicSidebar.tsx";

interface AppProps {
  readonly lesson: LessonManifest;
  readonly branding?: BrandingConfig;
  readonly theme: Theme;
  readonly onToggleTheme: () => void;
}

/** Presentation view for one open lesson. Remounted for every newly loaded lesson. */
export function App({ lesson, branding = brandingConfig, theme, onToggleTheme: toggleTheme }: AppProps) {
  const [position, setPosition] = useState(INITIAL_POSITION);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const resolved = resolvePosition(lesson, position);

  const dispatch = useCallback(
    (action: NavAction) => setPosition((pos) => navigate(lesson, pos, action)),
    [lesson],
  );

  const applyFullscreen = useCallback(async (enabled: boolean) => {
    try {
      const actual = await setFullscreen(enabled);
      setIsFullscreen(actual);
      // Entering fullscreen hides the sidebar; S can still show it temporarily.
      if (actual) setSidebarOpen(false);
    } catch (err) {
      console.error("Fullscreen toggle failed", err);
    }
  }, []);

  useEffect(() => onFullscreenChange(setIsFullscreen), []);
  // The window may already be fullscreen when a new lesson replaces this view.
  useEffect(() => {
    let active = true;
    getFullscreen().then(
      (fs) => {
        if (!active || !fs) return;
        setIsFullscreen(true);
        setSidebarOpen(false);
      },
      () => {},
    );
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => onShowShortcutsMenu(() => setShortcutsOpen(true)), []);

  useKeyboardShortcuts((command: AppCommand) => {
    switch (command.kind) {
      case "nav":
        dispatch(command.action);
        break;
      case "toggleSidebar":
        setSidebarOpen((open) => !open);
        break;
      case "toggleFullscreen":
        void applyFullscreen(!isFullscreen);
        break;
      case "toggleTheme":
        toggleTheme();
        break;
      case "toggleShortcuts":
        setShortcutsOpen((open) => !open);
        break;
      case "escape":
        if (shortcutsOpen) setShortcutsOpen(false);
        else if (isFullscreen) void applyFullscreen(false);
        break;
    }
  });

  return (
    <div className={`app${isFullscreen ? " is-fullscreen" : ""}`} data-testid="app">
      {sidebarOpen && (
        <TopicSidebar
          lesson={lesson}
          activeTopicIndex={position.topicIndex}
          onSelectTopic={(topicIndex) => {
            dispatch({ type: "goToTopic", topicIndex });
            // In fullscreen the sidebar is a temporary overlay: dismiss it.
            if (isFullscreen) setSidebarOpen(false);
          }}
        />
      )}
      <main className="main">
        {/* Click on the content = next step (Phase 4: disable while annotating). */}
        <Stage onContentClick={() => dispatch({ type: "nextStep" })}>
          <StepView
            key={`${resolved.topic.id}/${resolved.step.id}`}
            topic={resolved.topic}
            step={resolved.step}
          />
          <Branding config={branding} theme={theme} />
        </Stage>
        {!isFullscreen && (
          <ControlBar
            position={position}
            resolved={resolved}
            topicCount={lesson.topics.length}
            onNavigate={dispatch}
            onToggleSidebar={() => setSidebarOpen((open) => !open)}
            onToggleFullscreen={() => void applyFullscreen(!isFullscreen)}
            onShowShortcuts={() => setShortcutsOpen(true)}
            theme={theme}
            onToggleTheme={toggleTheme}
          />
        )}
      </main>
      {shortcutsOpen && <ShortcutsPanel onClose={() => setShortcutsOpen(false)} />}
    </div>
  );
}
