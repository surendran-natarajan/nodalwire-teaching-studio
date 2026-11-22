# Architecture

## Overview

```text
┌──────────────────────── Tauri 2 shell (src-tauri) ────────────────────────┐
│  One window "main". No custom Rust commands yet.                           │
│  Window permissions: set-fullscreen, is-fullscreen. A strict CSP is set.   │
│ ┌──────────────────────── React UI (src) ────────────────────────────────┐ │
│ │ lesson/validate ──► LessonManifest ──► App                             │ │
│ │                                          │                             │ │
│ │ navigation/keyboard ─► AppCommand ───────┤                             │ │
│ │ navigation/navigation (pure reducer) ◄───┘  position = (topic, step)   │ │
│ │                                                                        │ │
│ │ TopicSidebar │ Stage (fixed 1920×1080, scaled and letterboxed)         │ │
│ │              │   ├─ StepView  = f(topic, step)                         │ │
│ │              │   ├─ (Phase 3: scene/SVG, media)                        │ │
│ │              │   ├─ (Phase 4: annotation layer)                        │ │
│ │              │   └─ Branding (bottom-right)                            │ │
│ │              │ ControlBar (hidden in fullscreen)                       │ │
│ └────────────────────────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────────────┘
```

## Decisions

### ADR-1: The step is a complete state, not a change

The navigation state is only `(topicIndex, stepIndex)`. Each step in the
manifest describes everything that should be visible. The renderer never
replays earlier steps to reach a later one.

- **Why:** backward navigation, topic jumps and replaying a step all become
  trivially correct. No accumulated state can drift.
- **Consequence for Phase 3:** each animation is defined by a start state and
  an end state belonging to the step. Navigating to a step (forward or
  backward) resets to the start state and runs the animation, or snaps to the
  end state. Which of the two happens is a Phase 3 decision.

### ADR-2: Fixed logical stage

All content is laid out on a 1920×1080 logical canvas. The canvas is scaled
uniformly with a CSS transform and letterboxed. The pure function
`computeStageFit` does the maths, and `clientToStage` maps pointer
coordinates back to the canvas, ready for the annotation layer.

- **Why:** pixel-identical framing in the window, in fullscreen and in an OBS
  capture at 1080p. Annotations stay aligned at any size.

### ADR-3: Step navigation stops at topic boundaries

`→` on the last step does nothing; it does not move to the next topic.

- **Why:** changing topic is a deliberate presenter action, and from Phase 4
  it clears annotations. The control bar shows "↓ next topic" so the
  presenter is not left guessing.

### ADR-4: Hand-written validation, no schema library

`parseLessonManifest` builds a fresh, typed object. Unknown keys are
dropped. Every issue is reported at once, and size limits are enforced.

- **Why:** keeps dependencies minimal and gives full control over error
  messages and security rules.

### ADR-5: Platform adapter for fullscreen

`src/shell/fullscreen.ts` uses Tauri's native window API when it runs inside
Tauri, and the DOM Fullscreen API otherwise. The Tauri module is imported
lazily, so the web build and the tests do not need the Tauri runtime.

### ADR-6: No lesson content in the app

Since Phase 2 the app contains no lesson. Every lesson, including the
sample, is opened as a `.nwlesson` package through the same loader. A test
confirms that the committed sample package matches its source folder.

### ADR-7: Two themes, switched with CSS variables

`data-theme` on `<html>` selects either the dark set or the light set of
CSS variables. Every colour in the stylesheet comes from those variables.
The theme is saved in `localStorage`, and it is applied before the first
render so the screen does not flash. The logo has one file per theme. The
native title bar is matched through the `set_window_theme` Rust command.
On macOS the window's appearance and its background colour must both
change. Changing only one leaves the title bar dark or grey; this was
checked in the built app.

- **Consequence for Phase 3:** lesson SVG scenes have to look right in both
  themes. They should use theme-aware colours (for example
  `currentColor`, or classes that the Studio styles) instead of fixed
  dark-on-light colours. The specification will define this.

### ADR-8: Package handling split between Rust and TypeScript

```text
 Finder / dialog / drag-drop / menu / recent
                │  (paths never come from the web UI)
                ▼
 Rust  package.rs  ── validate archive (paths, types, sizes, ratio, symlinks)
                │     extract to <cache>/open-lessons/<id>/, check file signatures
                ▼
       session.rs  ── keep the current package, recent list, emit events
                │
     events: lesson-loading / lesson-loaded {manifest} / lesson-load-failed / lesson-closed
                ▼
 TS    Root.tsx    ── parseLessonManifest(manifest) → App, or an error panel
       <img>/<video> (Phase 3) ── nwlesson://localhost/<path> ── assets.rs
```

- **Rust** does every file operation. The UI cannot read files, and it never
  sends a path to the shell; it only asks to show the dialog or to open the
  recent entry at an index. This keeps the attack surface in one small,
  tested module.
- **TypeScript** validates the manifest, because the same code also runs in
  the `nwlesson` CLI. That guarantees that a lesson that passes
  `nwlesson validate` will open.
- **One rules file** (`spec/package-rules.json`) feeds both languages. The
  path checks are implemented twice and tested against one shared fixture.
- **Assets** are served by exact lookup in the validated file map. No
  file-system path is ever built from a URL, so traversal can only produce a
  404. Responses carry `nosniff` and a sandboxing CSP. Single byte ranges
  are supported for video.
- **Extraction** goes to the app cache folder, never next to the source
  file. The cache is cleared at start-up and at exit, and when another
  lesson is opened.
- A **failed load** never replaces the open lesson, which matters when the
  presenter is live.
- The **window title stays constant**, so OBS window-capture sources keep
  matching when lessons change.

### ADR-9: CLI without a build step

`tools/nwlesson.ts` runs directly on Node ≥ 22.18 using its built-in
TypeScript type stripping. For this reason the source uses explicit `.ts`
import extensions (`allowImportingTsExtensions`) and only erasable syntax
(`erasableSyntaxOnly`). The ZIP writer is about 100 lines with no
dependencies, and it writes a fixed timestamp, so builds are reproducible.

## Security posture

- Lesson text is rendered as React text nodes. HTML in lesson text is never
  interpreted.
- Only `heading`, `paragraph` and `bullets` blocks are accepted. Any other
  block type (for example `html`) is rejected.
- Tauri's CSP blocks remote scripts and remote connections. Images and media
  may come only from the app itself or from `nwlesson:`. The only Tauri
  permissions granted are window fullscreen and core events. The
  app-defined commands accept no file paths from the UI.
- Package validation: see ADR-8 and the spec, §3.

## Planned extension points

| Phase | Where |
| --- | --- |
| 3 – scenes and animation | new block types in `types.ts` and `validate.ts`, a new `src/animation/` engine, and scene layers inside `Stage` |
| 4 – annotation | `src/annotation/` canvas layer inside `Stage`, using `clientToStage` |
