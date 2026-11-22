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

### ADR-10: Animation is the route between two complete states

A scene block declares the full state of its managed elements (the
elements referenced anywhere for that SVG). `resolveSceneState` is pure.
`planAnimations` computes Web Animations keyframes from the previous
step's state to this one. They run only when advancing by exactly one step
within a topic (`entryBetween`), or on replay (`R`).

The DOM layer always applies the resting state first, and then animates
without `fill`. So whether an animation finishes, is cancelled, or never
runs (going back, jumps, reduced-motion settings), the element ends in
exactly the step's state.

`SceneView` is keyed by the SVG src, so consecutive steps that use the same
file share one DOM tree and can animate between each other. An element's
own `transform` attribute moves onto a wrapper `<g>`, so CSS transforms
compose with the author's positioning instead of replacing it.

### ADR-11: Scenes are inlined, so they are sanitised

To animate elements by id, an SVG has to be part of the page rather than
an `<img>`. `sanitizeSvg` parses the file as XML and rebuilds it from an
allow-list of elements and attributes. Scripts, `<style>`,
`<foreignObject>`, `<image>`, event handlers, external references and
anything unknown are removed. The result is inserted with `importNode`;
markup strings never reach `innerHTML`.

`svgScan` is a separate text-level linter that runs in the CLI and when a
lesson opens. It tells authors what would be stripped, checks the
`viewBox`, and collects ids for reference checks.

Scenes are loaded and checked before the presentation starts, so nothing
loads mid-recording.

### ADR-12: Video and the macOS autoplay policy

Tauri does not expose WebKit's autoplay switch, so media may only start in
response to a user action. Navigating with a key or a click is one. React
commits keyboard updates synchronously, and `VideoView` starts playback in
a layout effect, so `play()` runs inside the user's action. If the system
still refuses (for example, a lesson opened directly onto a video step), a
▶ button appears over the video. Video is served with byte ranges by the
asset protocol. Set `NWLESSON_DEBUG_ASSETS=1` to log asset requests.

### ADR-13: Annotations live in stage coordinates, scoped to a topic

The drawing layer is an SVG with the stage's own `viewBox` (1920×1080),
placed inside the scaled stage. Pointer positions are converted with the
stage's on-screen rectangle (`clientToStagePoint`), so a stroke drawn in a
small window lines up exactly in fullscreen or in a 1080p capture.

Pointer Events (with coalesced samples) cover mouse, trackpad and stylus.
Only the primary button and one pointer at a time draw. The stroke in
progress updates a single path element directly; finished strokes go to
App state. Paths are smoothed with quadratic curves between midpoints.

Strokes are tagged with their topic index. They render only for that
topic, and are discarded when the topic changes. They never touch lesson
content. While drawing, click-to-advance is disabled; keyboard navigation
still works.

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
| 4 – annotation | `src/annotation/` canvas layer inside `Stage`, using `clientToStage` |
