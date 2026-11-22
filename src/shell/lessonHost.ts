import { convertFileSrc } from "@tauri-apps/api/core";
import { isTauri } from "./fullscreen.ts";

/**
 * Bridge between the UI and the desktop shell for lesson packages.
 *
 * The shell does all file access: it shows the open dialog, receives
 * drag-and-drop and Finder "open" requests, validates and extracts the
 * package, and then reports the outcome through events. The UI only receives
 * the raw manifest, which it validates with parseLessonManifest().
 *
 * The interface exists so tests (and the browser dev mode) can supply a
 * different implementation.
 */
export interface LessonPayload {
  /** Increases with every successful load. */
  readonly loadId: number;
  readonly fileName: string;
  readonly path: string;
  /** Untrusted manifest JSON — must go through parseLessonManifest(). */
  readonly manifest: unknown;
  readonly assetCount: number;
  /** Paths of every file in the package (e.g. "scenes/network.svg"). */
  readonly files: readonly string[];
}

export interface PackageLoadError {
  readonly message: string;
  readonly details: readonly string[];
}

export interface RecentLesson {
  readonly index: number;
  readonly title: string;
  readonly fileName: string;
  readonly folder: string;
}

export interface LessonHostHandlers {
  readonly onLoading: (fileName: string) => void;
  readonly onLoaded: (payload: LessonPayload) => void;
  readonly onFailed: (fileName: string, error: PackageLoadError) => void;
  readonly onClosed: () => void;
}

export interface LessonHost {
  /** False in a plain browser: lessons can only be opened in the desktop app. */
  readonly canOpenFiles: boolean;
  subscribe(handlers: LessonHostHandlers): () => void;
  currentLesson(): Promise<LessonPayload | null>;
  recentLessons(): Promise<readonly RecentLesson[]>;
  openDialog(): Promise<void>;
  openRecent(index: number): Promise<void>;
  closeLesson(): Promise<void>;
  /** URL of an asset of the open package, for <img>/<video>. */
  assetUrl(path: string): string;
  /** Text content of an asset of the open package (used for SVG scenes). */
  readAsset(path: string): Promise<string>;
}

/** Scheme registered by the shell for assets of the open lesson. */
export const ASSET_PROTOCOL = "nwlesson";

const EVENTS = {
  loading: "lesson-loading",
  loaded: "lesson-loaded",
  failed: "lesson-load-failed",
  closed: "lesson-closed",
} as const;

function createTauriLessonHost(): LessonHost {
  const core = () => import("@tauri-apps/api/core");
  return {
    canOpenFiles: true,
    subscribe(handlers) {
      let disposed = false;
      const unlisteners: (() => void)[] = [];
      void import("@tauri-apps/api/event").then(async ({ listen }) => {
        const fns = await Promise.all([
          listen<{ fileName: string }>(EVENTS.loading, (e) => handlers.onLoading(e.payload.fileName)),
          listen<LessonPayload>(EVENTS.loaded, (e) => handlers.onLoaded(e.payload)),
          listen<{ fileName: string; error: PackageLoadError }>(EVENTS.failed, (e) =>
            handlers.onFailed(e.payload.fileName, e.payload.error),
          ),
          listen(EVENTS.closed, () => handlers.onClosed()),
        ]);
        if (disposed) fns.forEach((fn) => fn());
        else unlisteners.push(...fns);
      });
      return () => {
        disposed = true;
        unlisteners.forEach((fn) => fn());
      };
    },
    currentLesson: async () => (await core()).invoke<LessonPayload | null>("current_lesson"),
    recentLessons: async () => (await core()).invoke<RecentLesson[]>("recent_lessons"),
    openDialog: async () => (await core()).invoke("open_lesson_dialog"),
    openRecent: async (index) => (await core()).invoke("open_recent_lesson", { index }),
    closeLesson: async () => (await core()).invoke("close_lesson"),
    assetUrl: (path) => convertFileSrc(path, ASSET_PROTOCOL),
    readAsset: async (path) => {
      const response = await fetch(convertFileSrc(path, ASSET_PROTOCOL));
      if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
      return response.text();
    },
  };
}

/** Browser (non-Tauri) host: the UI runs, but packages cannot be opened. */
const browserLessonHost: LessonHost = {
  canOpenFiles: false,
  subscribe: () => () => {},
  currentLesson: async () => null,
  recentLessons: async () => [],
  openDialog: async () => {},
  openRecent: async () => {},
  closeLesson: async () => {},
  assetUrl: (path) => path,
  readAsset: async (path) => {
    throw new Error(`${path}: lessons can only be opened in the desktop app`);
  },
};

export function createLessonHost(): LessonHost {
  return isTauri() ? createTauriLessonHost() : browserLessonHost;
}
