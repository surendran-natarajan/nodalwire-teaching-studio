import type { NavAction } from "./navigation.ts";

/**
 * Pure key → command mapping. The React hook in useKeyboardShortcuts.ts only
 * wires this to window events, so the mapping itself is unit-testable.
 *
 * Esc is layered: it closes the shortcuts panel first, then leaves drawing
 * mode, then exits fullscreen (see App).
 */
export type AppCommand =
  | { readonly kind: "nav"; readonly action: NavAction }
  | { readonly kind: "toggleSidebar" }
  | { readonly kind: "toggleFullscreen" }
  | { readonly kind: "toggleShortcuts" }
  | { readonly kind: "toggleTheme" }
  | { readonly kind: "replayStep" }
  | { readonly kind: "toggleMedia" }
  | { readonly kind: "toggleAnnotation" }
  | { readonly kind: "clearAnnotations" }
  | { readonly kind: "escape" };

export interface KeyInput {
  readonly key: string;
  readonly metaKey: boolean;
  readonly ctrlKey: boolean;
  readonly altKey: boolean;
}

export function commandForKey(input: KeyInput): AppCommand | null {
  // Leave OS / app shortcuts (Cmd+Q, Cmd+F, Ctrl+Tab, …) untouched.
  if (input.metaKey || input.ctrlKey || input.altKey) return null;

  switch (input.key) {
    case "ArrowRight":
      return { kind: "nav", action: { type: "nextStep" } };
    case "ArrowLeft":
      return { kind: "nav", action: { type: "prevStep" } };
    case "ArrowDown":
      return { kind: "nav", action: { type: "nextTopic" } };
    case "ArrowUp":
      return { kind: "nav", action: { type: "prevTopic" } };
    case "s":
    case "S":
      return { kind: "toggleSidebar" };
    case "f":
    case "F":
      return { kind: "toggleFullscreen" };
    case "t":
    case "T":
      return { kind: "toggleTheme" };
    case "r":
    case "R":
      return { kind: "replayStep" };
    case " ":
      return { kind: "toggleMedia" };
    case "i":
    case "I":
      return { kind: "toggleAnnotation" };
    case "c":
    case "C":
      return { kind: "clearAnnotations" };
    case "?":
      return { kind: "toggleShortcuts" };
    case "Escape":
      return { kind: "escape" };
    default:
      return null;
  }
}

/**
 * Shortcut reference shown in the in-app shortcuts panel. Keep in sync with
 * commandForKey (a test enforces that every listed key is actually bound).
 */
export interface ShortcutEntry {
  readonly keys: readonly string[];
  /** Key values as produced by KeyboardEvent.key, used by the sync test. */
  readonly eventKeys: readonly string[];
  readonly description: string;
}

export const SHORTCUTS: readonly { readonly group: string; readonly items: readonly ShortcutEntry[] }[] = [
  {
    group: "Navigation",
    items: [
      { keys: ["→"], eventKeys: ["ArrowRight"], description: "Next step" },
      { keys: ["Click"], eventKeys: [], description: "Next step (click on the content)" },
      { keys: ["←"], eventKeys: ["ArrowLeft"], description: "Previous step" },
      { keys: ["↓"], eventKeys: ["ArrowDown"], description: "Next topic" },
      { keys: ["↑"], eventKeys: ["ArrowUp"], description: "Previous topic" },
      { keys: ["R"], eventKeys: ["r"], description: "Replay the current step" },
      { keys: ["Space"], eventKeys: [" "], description: "Play / pause the step's video" },
    ],
  },
  {
    group: "View",
    items: [
      { keys: ["S"], eventKeys: ["s"], description: "Show / hide topic sidebar" },
      { keys: ["F"], eventKeys: ["f"], description: "Toggle fullscreen" },
      { keys: ["T"], eventKeys: ["t"], description: "Switch dark / light theme" },
      { keys: ["Esc"], eventKeys: ["Escape"], description: "Close panel / stop drawing / exit fullscreen" },
      { keys: ["?"], eventKeys: ["?"], description: "Show / hide keyboard shortcuts" },
    ],
  },
  {
    group: "Annotation",
    items: [
      { keys: ["I"], eventKeys: ["i"], description: "Draw on the slide (I or Esc to stop)" },
      { keys: ["C"], eventKeys: ["c"], description: "Clear drawings" },
    ],
  },
];
