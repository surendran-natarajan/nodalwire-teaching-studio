/**
 * Presentation theme. Dark is the default (low glare for recording); light is
 * for bright rooms, projectors or a lighter video style. The choice is
 * remembered between sessions.
 */
export type Theme = "dark" | "light";

export const THEMES: readonly Theme[] = ["dark", "light"];
export const DEFAULT_THEME: Theme = "dark";
const STORAGE_KEY = "nodalwire.theme";

export function isTheme(value: unknown): value is Theme {
  return value === "dark" || value === "light";
}

export function nextTheme(theme: Theme): Theme {
  return theme === "dark" ? "light" : "dark";
}

export function loadTheme(storage: Pick<Storage, "getItem"> | undefined = safeStorage()): Theme {
  try {
    const stored = storage?.getItem(STORAGE_KEY);
    return isTheme(stored) ? stored : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export function saveTheme(theme: Theme, storage: Pick<Storage, "setItem"> | undefined = safeStorage()): void {
  try {
    storage?.setItem(STORAGE_KEY, theme);
  } catch {
    // Storage unavailable (e.g. private mode): the theme simply isn't remembered.
  }
}

/** Apply the theme to the document root so CSS variables switch everywhere. */
export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
}

function safeStorage(): Storage | undefined {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return undefined;
  }
}
