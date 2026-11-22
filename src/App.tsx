import { useCallback, useEffect, useState } from "react";
import { brandingConfig, type BrandingConfig } from "./config/branding";
import { applyTheme, loadTheme, nextTheme, saveTheme, type Theme } from "./config/theme";
import type { LessonManifest } from "./lesson/types";
import type { AppCommand } from "./navigation/keyboard";
import { INITIAL_POSITION, navigate, resolvePosition, type NavAction } from "./navigation/navigation";
import { useKeyboardShortcuts } from "./navigation/useKeyboardShortcuts";
import { Stage } from "./presentation/Stage";
import { StepView } from "./presentation/StepView";
import { onFullscreenChange, setFullscreen, setWindowTheme } from "./shell/fullscreen";
import { onShowShortcutsMenu } from "./shell/menuEvents";
import { Branding } from "./ui/Branding";
import { ControlBar } from "./ui/ControlBar";
import { ShortcutsPanel } from "./ui/ShortcutsPanel";
import { TopicSidebar } from "./ui/TopicSidebar";

interface AppProps {
  readonly lesson: LessonManifest;
  readonly branding?: BrandingConfig;
  /** Starting theme; defaults to the saved preference. */
  readonly initialTheme?: Theme;
}

export function App({ lesson, branding = brandingConfig, initialTheme }: AppProps) {
  const [position, setPosition] = useState(INITIAL_POSITION);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [theme, setTheme] = useState<Theme>(() => initialTheme ?? loadTheme());

  useEffect(() => {
    applyTheme(theme);
    saveTheme(theme);
    setWindowTheme(theme).catch((err) => console.error("Window theme change failed", err));
  }, [theme]);

  const toggleTheme = useCallback(() => setTheme(nextTheme), []);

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
