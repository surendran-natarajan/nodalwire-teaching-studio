# NodalWire Teaching Studio

An offline desktop app for presenting interactive technical lessons while
recording training videos.

## Purpose and problem

Recording a clear technical explainer, such as how data packets travel
through a network, usually means compromising: slide software has limited
diagram animation, video editing is slow to change, and custom web pages
can be fragile during a live take. A recording also needs consistent
framing for the capture software and controls that behave predictably
mid-take.

Teaching Studio separates the two jobs. Lessons are written in advance as
plain files and bundled into a single lesson package. The app opens the
package and presents it step by step, with animated diagrams, images,
video and on-screen drawing. It does not edit lessons and never needs a
network connection.

## Intended users

The app was built for NodalWire Academy's technical training videos. Its
intended users are:

- Presenters recording technical lessons with screen-capture software such
  as OBS Studio (Open Broadcaster Software).
- Lesson authors who prefer to write lessons as text and SVG files kept in
  version control.

## Contribution

Surendran Natarajan, founder of NodalWire, designed and directed the
project. This included defining the product and its requirements, writing
the lesson package specification and the development plan, and reviewing
and testing the work. The code was implemented with an AI coding assistant (Claude
Code).

## Approach

- **Each step is a complete state.** The screen always shows exactly what
  the current step describes, so moving backwards, jumping between topics
  or replaying a step is always correct.
- **A fixed 1920×1080 stage.** Content and drawings are laid out on one
  logical canvas that scales to the window, so framing is identical in a
  window, in fullscreen and in a 1080p recording.
- **Lesson files are treated as untrusted.** Packages are fully checked
  before anything is extracted, diagrams are cleaned of anything that could
  run code, and lesson scripts are never executed.
- **Designed for live use.** A failed load never replaces the lesson on
  screen, the window title stays fixed so capture sources keep working,
  and topic changes are always deliberate.
- **Small and offline.** Few dependencies, no accounts, no analytics and
  no network access.

## Implemented capabilities

- Opening lesson packages from a dialog, menu, drag and drop, Finder or a
  recent list, with clear reasons when a package is rejected.
- Safety checks on packages: unsafe paths, disallowed or disguised file
  types, oversized archives and archives built to expand excessively.
- Animated SVG diagrams (fade, move, scale, rotate, highlight, motion along
  a path), images and video, in single, split or stacked layouts.
- Keyboard and click navigation by step and by topic, a topic sidebar,
  fullscreen, replay and an in-app shortcuts panel.
- Freehand drawing over the slide, aligned at any window size.
- Dark and light themes.
- A command-line tool to create, validate and package lessons.
- A macOS installer (disk image).

## Current progress

- In use: it has been used to create academic videos for NodalWire
  Academy.
- Version 0.5.1: all five planned development phases are complete.
- Runs on macOS (Apple Silicon), with a complete sample networking lesson.
- An automated suite of 230 tests (web interface, command-line tool and
  native package handling) passes, along with strict type checking.
- Rendering, animation timing and recording setup are checked by hand
  against a release checklist.

The aim is faster and more dependable recording of technical lessons. That
is a design goal; no recording-time or audience results have been
measured.

## Technologies

Tauri 2 (desktop framework with a Rust core), Rust, React, TypeScript,
Vite, Vitest, Node.js, SVG and the Web Animations API.

## Status and next steps

Teaching Studio is a working MVP (minimum viable product) in use for
NodalWire Academy videos. It is macOS-only and not yet signed for public
distribution, and it presents lessons rather than editing them.

Planned next steps are support for more platforms (Intel Macs and Windows)
and producing further NodalWire Academy lessons with the app.
