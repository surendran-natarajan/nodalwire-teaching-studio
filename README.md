# NodalWire Teaching Studio

An offline desktop presentation runtime for interactive technical lessons.
It is designed for recording training videos with OBS Studio.

Lessons are prebuilt packages (`.nwlesson`) developed outside the app. The
Studio loads a lesson and presents it. It does not edit lessons.

**Who it is for:** built for NodalWire Academy, for presenters recording
technical explainers and for authors who write lessons as text and SVG
files in version control.

**Why it matters:** each step is a complete, repeatable state on a fixed
1920×1080 stage. Going back, jumping topics or replaying a step is always
exact, and framing is identical in a window, in fullscreen and in a 1080p
capture. Lesson packages are treated as untrusted and checked before
anything is opened, and the app works fully offline.

For the background, design decisions and test evidence, see the
[project case study](docs/project-case-study.md).

> **Status: v0.5 — MVP complete (Phases 1–5).** Opens `.nwlesson`
> packages with SVG diagrams, step-based animation, images and video, with
> annotation, fullscreen, themes, and the `nwlesson` authoring tool. Built
> and tested on macOS (Apple Silicon). See [docs/testing.md](docs/testing.md)
> for what is verified automatically and what to check by hand.

## Requirements (macOS)

- Node.js 20 or later and npm
- Rust (stable), installed with [rustup](https://rustup.rs)
- Xcode Command Line Tools: `xcode-select --install`

## Getting started

```sh
npm install
npm run tauri:dev       # run the desktop app with hot reload
```

To work on the UI in a browser without Rust, run `npm run dev` and open
http://localhost:1420. Fullscreen then uses the browser Fullscreen API.

## Opening lessons

Open a `.nwlesson` file in any of these ways:

- Double-click it in Finder. After the app has been built and run once, it
  owns the `.nwlesson` type.
- Drag it onto the window.
- **File → Open Lesson…** (⌘O), or the button on the welcome screen.
- Pick it from **Recent** on the welcome screen.

**File → Close Lesson** (⇧⌘W) returns to the welcome screen. If a package
is invalid, the reasons are shown in the app, and the lesson that is
already open stays open.

The sample lesson is `lessons/build/packet-travel.nwlesson`.

## Writing lessons

Keep lessons in their own folder or repository. Use the `nwlesson` tool:

```sh
npm link                                   # once: makes `nwlesson` available
nwlesson init my-lesson --title "My Lesson"
nwlesson validate my-lesson
nwlesson pack my-lesson                    # → build/my-lesson.nwlesson
```

See [docs/authoring-lessons.md](docs/authoring-lessons.md) and
[docs/lesson-package-spec.md](docs/lesson-package-spec.md).

## Testing

```sh
npm test                # web tests (vitest) and Rust tests (cargo)
npm run test:web        # web tests only
npm run test:rust       # Rust package and asset tests only
npm run typecheck       # strict TypeScript
npm run sample:pack     # rebuild lessons/build/packet-travel.nwlesson
node scripts/make-sample-scenes.mjs   # regenerate the sample's SVG scenes
```

### Troubleshooting media

Launch the app with `NWLESSON_DEBUG_ASSETS=1` to log every asset request
(path, byte range and status) to the terminal:

```sh
NWLESSON_DEBUG_ASSETS=1 "src-tauri/target/release/bundle/macos/NodalWire Teaching Studio.app/Contents/MacOS/nodalwire-teaching-studio"
```

## Building for macOS

```sh
CI=true npm run tauri:build
# → src-tauri/target/release/bundle/macos/NodalWire Teaching Studio.app
# → src-tauri/target/release/bundle/dmg/NodalWire Teaching Studio_0.5.1_aarch64.dmg
```

Install by opening the DMG and dragging the app to Applications. Full
instructions, including updating, signing and Intel Macs, are in
[docs/building-macos.md](docs/building-macos.md).

## Recording

See [docs/obs-recording.md](docs/obs-recording.md) for the OBS setup and a
pre-recording checklist.

## Using the app

See [docs/keyboard-shortcuts.md](docs/keyboard-shortcuts.md). In summary:
use `←` and `→` for steps, `↑` and `↓` for topics, `S` for the sidebar and
`F` for fullscreen, `T` for the dark or light theme, `R` to replay a step,
`Space` to play or pause a video, and `I` to draw (`C` clears, `Esc` stops). Press `?`, or choose **Help → Keyboard Shortcuts**
(`⌘/`), to see all shortcuts in the app.

## Themes

There are two themes: **dark** (the default, low glare for recording) and
**light**. Switch with `T` or the ☾/☀ button in the control bar. The choice is
remembered, and the macOS title bar follows the theme.

## Branding

The official logo source is `assets/fulllogo_transparent_nobuffer.png`. The
logo follows the theme:

- **Light theme:** the original artwork, resized only
  (`public/branding/nodalwire-academy-on-light.png`).
- **Dark theme:** the same artwork with the lettering in light grey and the
  blue mark unchanged (`public/branding/nodalwire-academy-on-dark.png`).

To regenerate both after the logo changes, run:

```sh
python3 -I scripts/make-logo-variants.py assets/fulllogo_transparent_nobuffer.png public/branding
```

Height (default 64 px at 1080p), margin and opacity (default 0.55) are set in
[src/config/branding.ts](src/config/branding.ts). If the image cannot be
loaded, a small text placeholder is shown instead.

The app icon shows the logo's three bars with a glossy 3D finish on a white
tile. It is generated from the official logo, so the bars keep their exact
shape:

```sh
python3 -I scripts/make-app-icon.py assets/fulllogo_transparent_nobuffer.png src-tauri/app-icon.png
npx tauri icon src-tauri/app-icon.png    # writes src-tauri/icons/ (remove icons/android and icons/ios)
```

## Documentation

- [docs/project-case-study.md](docs/project-case-study.md): purpose,
  decisions, architecture and verified status
- [docs/public-project-overview.md](docs/public-project-overview.md):
  standalone overview for sharing outside the repository
- [docs/architecture.md](docs/architecture.md): structure and design decisions
- [docs/lesson-package-spec.md](docs/lesson-package-spec.md): `.nwlesson`
  format (v1.0)
- [docs/authoring-lessons.md](docs/authoring-lessons.md): how to write and package lessons
- [docs/building-macos.md](docs/building-macos.md): build, install, update, sign
- [docs/obs-recording.md](docs/obs-recording.md): recording setup and checklist
- [docs/testing.md](docs/testing.md): automated coverage and the manual checklist
- [docs/keyboard-shortcuts.md](docs/keyboard-shortcuts.md)
- [AGENTS.md](AGENTS.md): guidance for coding agents

## License

Proprietary, developed for NodalWire Academy. All rights reserved. See
[LICENSE](LICENSE).
