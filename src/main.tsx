import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { applyTheme, loadTheme } from "./config/theme.ts";
import { Root } from "./Root.tsx";
import { createLessonHost } from "./shell/lessonHost.ts";
import "./styles/app.css";

// Apply the saved theme before the first render to avoid a flash.
const initialTheme = loadTheme();
applyTheme(initialTheme);

// No lesson content is compiled into the app: lessons are opened as
// .nwlesson packages through the desktop shell (see shell/lessonHost.ts).
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root host={createLessonHost()} initialTheme={initialTheme} />
  </StrictMode>,
);
