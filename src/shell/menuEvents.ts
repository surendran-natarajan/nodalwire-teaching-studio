import { isTauri } from "./fullscreen.ts";

/** Event emitted by the Rust shell when Help → Keyboard Shortcuts is chosen. */
export const SHOW_SHORTCUTS_EVENT = "show-shortcuts";

/** Subscribe to the native "Keyboard Shortcuts" menu item. No-op outside Tauri. */
export function onShowShortcutsMenu(callback: () => void): () => void {
  if (!isTauri()) return () => {};
  let disposed = false;
  let unlisten: (() => void) | undefined;
  void import("@tauri-apps/api/event").then(async ({ listen }) => {
    const fn = await listen(SHOW_SHORTCUTS_EVENT, () => callback());
    if (disposed) fn();
    else unlisten = fn;
  });
  return () => {
    disposed = true;
    unlisten?.();
  };
}
