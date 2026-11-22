import { useCallback, useEffect, useMemo, useState } from "react";
import { AnnotationLayer } from "./annotation/AnnotationLayer.tsx";
import { addStroke, strokesForTopic, type Annotations, type Stroke } from "./annotation/strokes.ts";
import { brandingConfig, type BrandingConfig } from "./config/branding.ts";
import type { Theme } from "./config/theme.ts";
import type { LessonManifest } from "./lesson/types.ts";
import type { AppCommand } from "./navigation/keyboard.ts";
import {
  entryBetween,
  INITIAL_POSITION,
  navigate,
  resolvePosition,
  type NavAction,
  type NavPosition,
  type StepEntry,
} from "./navigation/navigation.ts";
import { useKeyboardShortcuts } from "./navigation/useKeyboardShortcuts.ts";
import { EMPTY_RESOURCES, type LessonResources } from "./presentation/resources.ts";
import { Stage } from "./presentation/Stage.tsx";
import { StepView } from "./presentation/StepView.tsx";
import { managedElementIds } from "./scene/sceneState.ts";
import { sceneSources } from "./scene/svgScan.ts";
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
  /** Assets of the open package (scenes, asset URLs). */
  readonly resources?: LessonResources;
}

interface NavState {
  readonly position: NavPosition;
  readonly entry: StepEntry;
  /** Incremented by R: re-runs the current step's animations and video. */
  readonly replayNonce: number;
}

const INITIAL_NAV: NavState = { position: INITIAL_POSITION, entry: "snap", replayNonce: 0 };

/** Presentation view for one open lesson. Remounted for every newly loaded lesson. */
export function App({
  lesson,
  branding = brandingConfig,
  theme,
  onToggleTheme: toggleTheme,
  resources = EMPTY_RESOURCES,
}: AppProps) {
  const [nav, setNav] = useState<NavState>(INITIAL_NAV);
  const [mediaToggleNonce, setMediaToggleNonce] = useState(0);
  const [annotating, setAnnotating] = useState(false);
  const [annotations, setAnnotations] = useState<Annotations>({ topicIndex: 0, strokes: [] });
  const { position } = nav;
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const resolved = resolvePosition(lesson, position);
  const previousStep = resolved.topic.steps[position.stepIndex - 1] ?? null;
  // Drawings belong to a topic: they stay across its steps and vanish on a topic change.
  const strokes = strokesForTopic(annotations, position.topicIndex);
  const addAnnotation = useCallback(
    (stroke: Stroke) => setAnnotations((a) => addStroke(a, position.topicIndex, stroke)),
    [position.topicIndex],
  );
  // Changing topic discards the drawings (they do not come back on return).
  useEffect(() => {
    setAnnotations((a) => (a.topicIndex === position.topicIndex ? a : { topicIndex: position.topicIndex, strokes: [] }));
  }, [position.topicIndex]);
  const clearAnnotations = useCallback(
    () => setAnnotations({ topicIndex: position.topicIndex, strokes: [] }),
    [position.topicIndex],
  );

  // Scene src → element ids the Studio controls; computed once per lesson.
  const managedBySrc = useMemo(
    () => new Map(sceneSources(lesson).map((src) => [src, managedElementIds(lesson, src)] as const)),
    [lesson],
  );

  const dispatch = useCallback(
    (action: NavAction) =>
      setNav((prev) => {
        const next = navigate(lesson, prev.position, action);
        if (next === prev.position) return prev;
        return { position: next, entry: entryBetween(prev.position, next), replayNonce: prev.replayNonce };
      }),
    [lesson],
  );

  const replay = useCallback(
    () => setNav((prev) => ({ ...prev, entry: "replay", replayNonce: prev.replayNonce + 1 })),
    [],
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
      case "replayStep":
        replay();
        break;
      case "toggleMedia":
        setMediaToggleNonce((n) => n + 1);
        break;
      case "toggleAnnotation":
        setAnnotating((on) => !on);
        break;
      case "clearAnnotations":
        clearAnnotations();
        break;
      case "toggleShortcuts":
        setShortcutsOpen((open) => !open);
        break;
      case "escape":
        if (shortcutsOpen) setShortcutsOpen(false);
        else if (annotating) setAnnotating(false);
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
        {/* Click on the content = next step, except while drawing. */}
        <Stage onContentClick={annotating ? undefined : () => dispatch({ type: "nextStep" })}>
          <StepView
            topic={resolved.topic}
            step={resolved.step}
            previousStep={previousStep}
            entry={nav.entry}
            replayNonce={nav.replayNonce}
            mediaToggleNonce={mediaToggleNonce}
            resources={resources}
            managedBySrc={managedBySrc}
          />
          <Branding config={branding} theme={theme} />
          <AnnotationLayer strokes={strokes} active={annotating} onStroke={addAnnotation} />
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
            annotating={annotating}
            hasAnnotations={strokes.length > 0}
            onToggleAnnotation={() => setAnnotating((on) => !on)}
            onClearAnnotations={clearAnnotations}
            theme={theme}
            onToggleTheme={toggleTheme}
          />
        )}
      </main>
      {shortcutsOpen && <ShortcutsPanel onClose={() => setShortcutsOpen(false)} />}
    </div>
  );
}
