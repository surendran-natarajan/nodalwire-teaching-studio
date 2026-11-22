import { useState } from "react";
import type { BrandingConfig } from "../config/branding.ts";
import type { Theme } from "../config/theme.ts";
import type { RecentLesson } from "../shell/lessonHost.ts";

interface WelcomeScreenProps {
  readonly branding: BrandingConfig;
  readonly theme: Theme;
  readonly canOpenFiles: boolean;
  readonly recent: readonly RecentLesson[];
  readonly loadingFile: string | null;
  readonly onOpen: () => void;
  readonly onOpenRecent: (index: number) => void;
  readonly onToggleTheme: () => void;
}

/** Shown when no lesson is open. */
export function WelcomeScreen({
  branding,
  theme,
  canOpenFiles,
  recent,
  loadingFile,
  onOpen,
  onOpenRecent,
  onToggleTheme,
}: WelcomeScreenProps) {
  const [logoFailed, setLogoFailed] = useState<string | null>(null);
  const logo = branding.logos?.[theme] ?? null;
  const busy = loadingFile !== null;

  return (
    <div className="welcome" data-testid="welcome">
      <button
        type="button"
        className="welcome-theme"
        onClick={onToggleTheme}
        title={`Switch to ${theme === "dark" ? "light" : "dark"} theme (T)`}
        aria-label="Switch theme"
      >
        {theme === "dark" ? "☾" : "☀"}
      </button>

      <div className="welcome-card">
        {logo && logo !== logoFailed ? (
          <img className="welcome-logo" src={logo} alt="NodalWire Academy" onError={() => setLogoFailed(logo)} />
        ) : (
          <div className="welcome-logo-text">{branding.placeholderText}</div>
        )}
        <h1 className="welcome-title">Teaching Studio</h1>

        {canOpenFiles ? (
          <>
            <button type="button" className="welcome-open" onClick={onOpen} disabled={busy} data-testid="open-lesson">
              {busy ? `Opening ${loadingFile}…` : "Open Lesson…"}
              {!busy && <kbd>⌘O</kbd>}
            </button>
            <p className="welcome-hint">or drop a .nwlesson file anywhere in this window</p>
          </>
        ) : (
          <p className="welcome-hint" data-testid="browser-note">
            Lessons open in the desktop app. Run <code>npm run tauri:dev</code>.
          </p>
        )}

        {canOpenFiles && recent.length > 0 && (
          <section className="welcome-recent" aria-label="Recent lessons">
            <h2>Recent</h2>
            <ul>
              {recent.map((item) => (
                <li key={`${item.index}:${item.folder}/${item.fileName}`}>
                  <button
                    type="button"
                    onClick={() => onOpenRecent(item.index)}
                    disabled={busy}
                    title={`${item.folder}/${item.fileName}`}
                  >
                    <span className="recent-title">{item.title}</span>
                    <span className="recent-file">{item.fileName}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
