import { useCallback, useEffect, useRef, useState } from "react";
import { App } from "./App.tsx";
import { brandingConfig, type BrandingConfig } from "./config/branding.ts";
import { applyTheme, loadTheme, nextTheme, saveTheme, type Theme } from "./config/theme.ts";
import { prepareLesson } from "./lesson/prepareLesson.ts";
import type { LessonManifest } from "./lesson/types.ts";
import { LessonValidationError } from "./lesson/validate.ts";
import { commandForKey } from "./navigation/keyboard.ts";
import type { LessonResources } from "./presentation/resources.ts";
import { setWindowTheme } from "./shell/fullscreen.ts";
import type { LessonHost, LessonPayload, RecentLesson } from "./shell/lessonHost.ts";
import { LoadErrorPanel, type LoadErrorInfo } from "./ui/LoadErrorPanel.tsx";
import { WelcomeScreen } from "./ui/WelcomeScreen.tsx";

interface RootProps {
  readonly host: LessonHost;
  readonly branding?: BrandingConfig;
  readonly initialTheme?: Theme;
}

interface OpenLesson {
  readonly lesson: LessonManifest;
  readonly payload: LessonPayload;
  readonly resources: LessonResources;
}

/**
 * Top level: owns the theme, the open lesson and load errors. Shows the
 * welcome screen when no lesson is open, otherwise the presentation (App).
 *
 * A failed load never replaces the lesson that is currently open.
 */
export function Root({ host, branding = brandingConfig, initialTheme }: RootProps) {
  const [theme, setTheme] = useState<Theme>(() => initialTheme ?? loadTheme());
  const [open, setOpen] = useState<OpenLesson | null>(null);
  const [loadingFile, setLoadingFile] = useState<string | null>(null);
  const [error, setError] = useState<LoadErrorInfo | null>(null);
  const [recent, setRecent] = useState<readonly RecentLesson[]>([]);

  useEffect(() => {
    applyTheme(theme);
    saveTheme(theme);
    setWindowTheme(theme).catch((err) => console.error("Window theme change failed", err));
  }, [theme]);
  const toggleTheme = useCallback(() => setTheme(nextTheme), []);

  const refreshRecent = useCallback(() => {
    host.recentLessons().then(setRecent, (err) => console.error("Could not read recent lessons", err));
  }, [host]);

  // Only the most recent load may update the screen.
  const latestLoad = useRef(0);
  const showPayload = useCallback(
    async (payload: LessonPayload) => {
      latestLoad.current = payload.loadId;
      setLoadingFile(payload.fileName);
      try {
        const prepared = await prepareLesson(payload.manifest, payload.files, (path) => host.readAsset(path));
        if (latestLoad.current !== payload.loadId) return;
        const resources: LessonResources = { assetUrl: (path) => host.assetUrl(path), scenes: prepared.scenes };
        setOpen({ lesson: prepared.lesson, payload, resources });
        setError(null);
      } catch (err) {
        if (latestLoad.current !== payload.loadId) return;
        setError({
          fileName: payload.fileName,
          message: "The package is safe, but its lesson content has problems:",
          details: err instanceof LessonValidationError ? err.issues : [String(err)],
        });
      } finally {
        if (latestLoad.current === payload.loadId) setLoadingFile(null);
      }
    },
    [host],
  );

  // Subscribe before asking for the current lesson, so nothing is missed.
  const handlersRef = useRef({ showPayload, refreshRecent });
  handlersRef.current = { showPayload, refreshRecent };
  useEffect(() => {
    const unsubscribe = host.subscribe({
      onLoading: (fileName) => setLoadingFile(fileName),
      onLoaded: (payload) => {
        void handlersRef.current.showPayload(payload);
        handlersRef.current.refreshRecent();
      },
      onFailed: (fileName, err) => {
        setLoadingFile(null);
        setError({ fileName, message: err.message, details: err.details });
        handlersRef.current.refreshRecent();
      },
      onClosed: () => {
        setOpen(null);
        setLoadingFile(null);
        handlersRef.current.refreshRecent();
      },
    });
    host.currentLesson().then(
      (payload) => {
        if (payload) void handlersRef.current.showPayload(payload);
      },
      (err) => console.error("Could not query the open lesson", err),
    );
    handlersRef.current.refreshRecent();
    return unsubscribe;
  }, [host]);

  // Theme shortcut on the welcome screen (App handles keys while a lesson is open).
  useEffect(() => {
    if (open) return;
    const listener = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (commandForKey(event)?.kind === "toggleTheme") toggleTheme();
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [open, toggleTheme]);

  const errorPanel = error && <LoadErrorPanel error={error} onDismiss={() => setError(null)} />;

  if (!open) {
    return (
      <div className="root">
        <WelcomeScreen
          branding={branding}
          theme={theme}
          canOpenFiles={host.canOpenFiles}
          recent={recent}
          loadingFile={loadingFile}
          onOpen={() => void host.openDialog()}
          onOpenRecent={(index) => void host.openRecent(index)}
          onToggleTheme={toggleTheme}
        />
        {errorPanel}
      </div>
    );
  }

  return (
    <div className="root">
      <App
        // A new load always starts fresh at topic 1, step 1.
        key={open.payload.loadId}
        lesson={open.lesson}
        branding={branding}
        theme={theme}
        onToggleTheme={toggleTheme}
        resources={open.resources}
      />
      {loadingFile && (
        <div className="loading-toast" role="status">
          Opening {loadingFile}…
        </div>
      )}
      {errorPanel}
    </div>
  );
}
