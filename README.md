# NodalWire Teaching Studio

An offline desktop presentation runtime for interactive technical lessons.
It is designed for recording training videos with OBS Studio.

Lessons are prebuilt packages (`.nwlesson`) developed outside the app. The
Studio loads a lesson and presents it. It does not edit lessons.

> **Status: v0.1 — Phase 1 (Foundation).** Two-level navigation, topic
> sidebar, 16:9 letterboxed stage, fullscreen, branding placeholder, and a
> text-only sample lesson. Package loading, SVG scenes, animation, video and
> annotation come in later phases. See [AGENTS.md](AGENTS.md).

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

## Testing

```sh
npm test                # unit tests and jsdom integration tests
npm run typecheck       # strict TypeScript
```

## Building for macOS

```sh
npm run tauri:build
# → src-tauri/target/release/bundle/macos/NodalWire Teaching Studio.app
# → src-tauri/target/release/bundle/dmg/…dmg
```

To build only the `.app`, run `npx tauri build --bundles app`. The bundle is
not code-signed. To open it on another Mac, right-click it and choose
**Open**, or sign it with your Developer ID.

## Using the app

See [docs/keyboard-shortcuts.md](docs/keyboard-shortcuts.md). In summary:
use `←` and `→` for steps, `↑` and `↓` for topics, `S` for the sidebar and
`F` for fullscreen, and `T` for the dark or light theme. Press `?`, or choose **Help → Keyboard Shortcuts**
(`⌘/`), to see all shortcuts in the app.

### OBS tips

- Use **Window Capture** on "NodalWire Teaching Studio", or capture the
  display while the app is in fullscreen (`F`).
- The stage is always 16:9, so content keeps its framing at 1920×1080.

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

The app icon in `src-tauri/icons/` is a plain placeholder. To replace it, run
`npx tauri icon path/to/icon.png`.

## Documentation

- [docs/architecture.md](docs/architecture.md): structure and design decisions
- [docs/lesson-package-spec.md](docs/lesson-package-spec.md): `.nwlesson`
  format (draft v1.0)
- [docs/keyboard-shortcuts.md](docs/keyboard-shortcuts.md)
- [AGENTS.md](AGENTS.md): guidance for coding agents
