# NodalWire Teaching Studio: project case study

**Status:** version 0.5.1, minimum viable product (MVP). All five planned
development phases are complete. The project builds and runs on macOS
(Apple Silicon). Its owner has used it to create academic videos for
NodalWire Academy. Versions 0.5.0 and 0.5.1 are tagged in git, but no
release has been published or distributed to other users.

## Overview

Teaching Studio is an offline desktop app for presenting interactive
technical lessons while recording training videos. A lesson is prepared in
advance as a single package file (`.nwlesson`). The app opens the package
and presents it one step at a time, with animated diagrams, images, video
and on-screen drawing. It does not edit lessons, and it never needs a
network connection.

## Problem and intended users

Recording a technical explainer, such as how a packet crosses a network,
usually means choosing between slide software with limited diagram
animation, a video editor (slow to change), or custom web pages (fragile
during a live take). Each recording also needs predictable framing for the
capture software and controls that cannot go wrong mid-take.

The app was built for NodalWire Academy's technical training videos. Its
intended users are:

- **Presenters** recording lessons with OBS Studio (Open Broadcaster
  Software, a free screen-recording and streaming tool).
- **Lesson authors** who write lessons as plain files (JSON text plus SVG
  diagrams) and keep them in version control, separate from the app.

The sample lesson in the repository, *How Data Packets Travel Through a
Network*, reflects the networking subject matter the tool was built around.

## My contribution

Surendran Natarajan designed and directed the project, and the code was
implemented with AI-assisted development (Claude Code).

Confirmed by Surendran:

- **Product definition:** what the app does, who it is for, and its
  requirements as a recording tool for NodalWire Academy.
- **Specification and phase plan:** the lesson package format, the five
  development phases, and the rules that coding agents must follow
  (recorded in `AGENTS.md`).
- **Review and testing:** reviewing the AI-generated changes and running
  the manual checks on the built app.

Documented in the repository:

- Surendran is the author of every commit (eight commits, November 2026),
  and every commit carries a `Co-Authored-By: Claude` trailer.
- The NodalWire Academy logo used in the app is the official brand file;
  the app derives theme variants from it rather than redrawing it.

## Approach and important decisions

The design decisions are recorded as numbered decisions in
[architecture.md](architecture.md). The ones that shape the product most:

- **Each step is a complete state.** What is on screen is a pure function
  of the current topic and step. Going back, jumping between topics or
  replaying a step cannot leave stray state behind. Animations only run
  from the previous step's state to the next one, and the final state is
  applied first, so an interrupted animation still ends in the right place.
- **A fixed logical stage.** All content and annotations use a 1920×1080
  canvas that is scaled and letterboxed to fit the window. Framing is the
  same in a small window, in fullscreen and in a 1080p capture.
- **Lessons are untrusted input.** Only the native (Rust) layer touches
  lesson files. Archives are fully validated before anything is extracted.
  Lesson SVG is rebuilt from an allow-list before it reaches the page, and
  lesson scripts are never run.
- **One set of package rules for two languages.** Limits, folders and file
  types live in one rules file read by both the Rust shell and the
  TypeScript validator. The path checks are implemented in both and tested
  against one shared set of cases. The same TypeScript validator runs in
  the authoring command-line tool (CLI), so a lesson that passes
  `nwlesson validate` will open.
- **Built for live recording.** A failed load never replaces the open
  lesson. The window title stays constant so OBS window capture keeps
  matching. Held keys do not repeat, and stepping stops at topic
  boundaries so a topic change is always deliberate.
- **Minimal dependencies.** The runtime dependencies are React and the
  Tauri API. Manifest validation and the ZIP writer are small hand-written
  functions rather than libraries.

## Implemented capabilities

Verified by the automated tests listed below, and, where noted in
[testing.md](testing.md), by manual checks of the built app:

- **Opening lessons:** file dialog, menu, drag and drop, Finder
  double-click (the app registers the `.nwlesson` type) and a recent list.
  Invalid packages are rejected with a list of reasons.
- **Package safety:** rejection of path traversal, absolute paths,
  symbolic links, duplicate or case-colliding names, disallowed file types,
  files whose content does not match their extension, oversized archives
  and "ZIP bombs" (archives that expand to an excessive size).
- **Asset serving:** a custom `nwlesson://` protocol serves only files of
  the open, validated package, with byte-range support for video.
- **Presentation:** text blocks, sanitised SVG scenes, images and video;
  split and stacked layouts; step animations (show and hide, opacity, move,
  scale, rotate, highlight, motion along waypoints); replay with `R`;
  video play and pause with `Space`.
- **Navigation:** steps with `←`/`→`, topics with `↑`/`↓`, a topic sidebar,
  click-to-advance, fullscreen, and an in-app shortcuts panel.
- **Annotation:** freehand drawing over the slide in stage coordinates
  (mouse, trackpad or stylus), cleared on every topic change.
- **Themes and branding:** dark and light themes, with the macOS title bar
  following the theme, and a small dimmed logo.
- **Authoring CLI:** `nwlesson init`, `validate` and `pack`, producing
  reproducible packages.
- **Packaging:** a macOS `.app` and `.dmg` build.

No features are marked experimental or partially implemented in the
repository.

## Architecture

```mermaid
flowchart LR
  A["Lesson folder<br/>(JSON + SVG + media)"] -->|nwlesson pack| B[".nwlesson package"]
  B -->|open| C["Rust shell:<br/>validate and extract"]
  C --> D["Session:<br/>open lesson, recent list"]
  D -->|events with manifest| E["React UI:<br/>manifest validator,<br/>scene preparation"]
  E --> F["Stage 1920×1080:<br/>steps, scenes, media,<br/>annotation layer"]
  F -->|nwlesson:// requests| G["Asset protocol:<br/>package files only"]
  G --> D
```

- **Desktop shell (Rust, Tauri 2).** Tauri is a framework for desktop apps
  with a web user interface and a Rust core. The shell handles every file
  operation: archive validation and extraction into the app cache, the
  session (open lesson, recent lessons, cache clean-up) and the asset
  protocol. The web layer never sends a file path to the shell.
- **User interface (React, TypeScript).** It validates the manifest,
  prepares scenes before the presentation starts, and renders the stage.
  Navigation is a pure reducer over `(topic, step)`; components stay thin.
- **Authoring CLI (Node.js).** It runs the TypeScript sources directly,
  shares the validator and SVG checks with the app, and writes the package.

## Testing and validation

Run on 28 November 2026 for this case study, on macOS:

| Check | Result |
| --- | --- |
| `npm test`: Vitest (web, CLI, end-to-end with the real sample lesson) | 16 files, 206 tests passed |
| `npm test`: `cargo test` (Rust package validation, asset protocol, session) | 24 tests passed |
| `npm run typecheck` (strict TypeScript) | No errors |
| `nwlesson validate lessons/packet-travel` | Valid |

The tests cover the behaviours listed in [testing.md](testing.md),
including offline operation (no remote URLs, no sockets, a content
security policy with no network origins) and agreement between the Rust
and TypeScript path rules.

Limits of this evidence:

- The web tests run in jsdom, which has no layout engine or media
  playback. Real rendering, animation timing and input need manual checks.
- [testing.md](testing.md) records manual checks of the built v0.5.0 app
  (launch, opening from Finder, malicious-package rejection, scene
  rendering in WebKit, no network sockets, DMG mounting) and a manual
  checklist for each release. These were not repeated for this case study,
  and the app and DMG were not rebuilt.

## Current progress

- In use: the owner has used the app to create academic videos for
  NodalWire Academy (reported by the owner; the videos are not part of
  this repository).
- A working macOS desktop app at version 0.5.1, with one complete sample
  lesson (four topics, thirteen steps).
- A documented lesson package format (v1.0) with an authoring tool and a
  starter template for a separate lessons repository.
- An automated test suite that passes, as listed above.

The intended benefits, faster and more reliable recording of technical
lessons, are design goals. No measurements of recording time or audience
results have been made.

## Limitations and next steps

- **macOS only, Apple Silicon by default.** An Intel or universal build is
  documented but is not the default. Other platforms are not built.
- **Ad-hoc signed.** Builds have no Apple Developer ID, so other Macs show
  a security warning until the app is signed and notarised.
- **Presentation only.** There is no lesson editor; lessons are written as
  files.
- **Limited content types.** Text, SVG scenes, PNG/JPEG images and MP4
  video. Video may need a click to start when macOS blocks autoplay.
- **Manual release checks.** The macOS web view cannot be driven by an
  automated browser driver, so final checks need a person.

Planned next steps (not started, and not yet broken into phases):

- **More platforms:** Intel or universal macOS builds, and Windows. A
  Windows version would need the macOS-specific parts reviewed, such as
  the title-bar theming, menus and file associations.
- **More lessons:** producing further NodalWire Academy lessons with the
  existing app.
