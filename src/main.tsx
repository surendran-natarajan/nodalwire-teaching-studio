import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { applyTheme, loadTheme } from "./config/theme";
import { parseLessonManifest } from "./lesson/validate";
import "./styles/app.css";

/*
 * PHASE 1 ONLY: the sample lesson manifest is bundled at build time so the
 * vertical slice can be demonstrated without a package loader. It still goes
 * through the same validator that imported packages will use. Phase 2
 * replaces this import with the .nwlesson loader (file picker + ZIP
 * validation), after which no lesson content is compiled into the app.
 */
import sampleLessonJson from "../lessons/packet-travel/lesson.json";

const initialTheme = loadTheme();
applyTheme(initialTheme);

const root = createRoot(document.getElementById("root")!);

try {
  const lesson = parseLessonManifest(sampleLessonJson);
  root.render(
    <StrictMode>
      <App lesson={lesson} initialTheme={initialTheme} />
    </StrictMode>,
  );
} catch (err) {
  root.render(
    <div className="fatal-error" role="alert">
      <h1>Could not open lesson</h1>
      <pre>{err instanceof Error ? err.message : String(err)}</pre>
    </div>,
  );
}
