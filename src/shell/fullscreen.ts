/**
 * Fullscreen abstraction. Inside Tauri we use the native window API (true
 * macOS fullscreen, no browser chrome). In a plain browser (dev, tests) we
 * fall back to the DOM Fullscreen API so the UI can still be exercised.
 *
 * The Tauri module is imported lazily so the web build and tests never need
 * the Tauri runtime.
 */

export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function setFullscreen(enabled: boolean): Promise<boolean> {
  if (isTauri()) {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    const win = getCurrentWindow();
    await win.setFullscreen(enabled);
    return win.isFullscreen();
  }
  if (enabled && !document.fullscreenElement) {
    await document.documentElement.requestFullscreen?.();
  } else if (!enabled && document.fullscreenElement) {
    await document.exitFullscreen?.();
  }
  return Boolean(document.fullscreenElement);
}

/** Current fullscreen state of the window. */
export async function getFullscreen(): Promise<boolean> {
  if (isTauri()) {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    return getCurrentWindow().isFullscreen();
  }
  return Boolean(document.fullscreenElement);
}

/**
 * Notify when fullscreen changes for reasons outside our control (e.g. the
 * user uses the macOS green button or Ctrl+Cmd+F). Returns an unsubscribe fn.
 */
export function onFullscreenChange(callback: (isFullscreen: boolean) => void): () => void {
  if (isTauri()) {
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void import("@tauri-apps/api/window").then(async ({ getCurrentWindow }) => {
      const win = getCurrentWindow();
      const fn = await win.onResized(async () => callback(await win.isFullscreen()));
      if (disposed) fn();
      else unlisten = fn;
    });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }
  const listener = () => callback(Boolean(document.fullscreenElement));
  document.addEventListener("fullscreenchange", listener);
  return () => document.removeEventListener("fullscreenchange", listener);
}

/**
 * Match the native title bar to the app theme, via the shell's
 * `set_window_theme` command (see src-tauri/src/lib.rs). No-op outside Tauri.
 */
export async function setWindowTheme(theme: "dark" | "light"): Promise<void> {
  if (!isTauri()) return;
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("set_window_theme", { theme });
}
