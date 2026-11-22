# AGENTS.md — guidance for coding agents

NodalWire Teaching Studio is an offline desktop **presentation runtime** for
prebuilt lesson packages (`.nwlesson`). It is used live while recording with
OBS. It is not a slide editor.

## Current status

- **Phase 1 (Foundation): done.** Window, 16:9 stage, sidebar, two-level
  navigation, fullscreen, themes, logo, shortcuts panel, click-to-advance.
- **Phase 3 (presentation): done.** SVG scenes (sanitised, theme-aware),
  step-state animation (hide/show, opacity, translate, scale, rotate,
  highlight, waypoint motion), image and video blocks, `split`/`stack`
  layouts, `R` replay, `Space` play/pause.
- **Phase 2 (packages): done.** `.nwlesson` loading (dialog, menu,
  drag-and-drop, Finder, recent), archive validation and extraction in Rust,
  the `nwlesson://` asset protocol, and the `nwlesson` CLI
  (init/validate/pack).
- **Phase 4 (annotation): done.** Drawing layer inside the stage (stage
  coordinates), `I` / `Esc` / `C`, cleared on topic change, Pointer Events.
- **Phase 5 (testing and packaging): done.** End-to-end test of the real
  sample, offline tests, a `.dmg` build, build/OBS/testing docs. Release
  checks: `npm test`, then the manual checklist in `docs/testing.md`.

All planned phases are complete. Do not add features the user has not
asked for.

## Commands

```sh
npm install
npm test             # vitest + cargo test
npm run typecheck    # strict tsc
npm run nwlesson -- validate <folder>   # lesson CLI
npm run sample:pack  # rebuild lessons/build/packet-travel.nwlesson (commit it)
npm run dev          # web-only dev server at http://localhost:1420
npm run tauri:dev    # desktop app with hot reload (needs Rust)
CI=true npm run tauri:build  # release .app and .dmg in src-tauri/target/release/bundle
```

Rust is required for Tauri commands. If `cargo` is not on PATH, use
`export PATH="$HOME/.cargo/bin:$PATH"`.

Run `npm test` and `npm run typecheck` before you finish any change.

## Layout

| Path | Responsibility |
| --- | --- |
| `src-tauri/` | Desktop shell (Rust). Keep it minimal; add native code only when the web layer cannot do the job. |
| `src-tauri/src/package.rs` | Archive validation and extraction (security-critical). |
| `src-tauri/src/assets.rs` | `nwlesson://` protocol: serves only files of the open, validated package. |
| `src-tauri/src/session.rs` | The open lesson, recent lessons, cache cleanup, load events. |
| `spec/package-rules.json` | Package limits, folders and types. Read by BOTH Rust and TypeScript. |
| `src/lesson/` | Manifest types, the manifest validator, and the package path rules (`packageRules.ts`). |
| `src/Root.tsx` | Welcome screen or lesson; theme; load errors. |
| `tools/` | `nwlesson` CLI (runs on Node with type stripping; no build step). |
| `templates/lessons-repo/` | Starter files for a separate lessons repository. |
| `src/navigation/` | Pure navigation reducer, key mapping, and the keyboard hook. |
| `src/presentation/` | Stage geometry and fit, step rendering, SceneView, VideoView. |
| `src/annotation/` | `strokes.ts` (pure geometry and topic scoping), `AnnotationLayer.tsx` (Pointer Events → SVG paths). |
| `src/scene/` | `svgScan` (author lint, shared with the CLI), `sanitizeSvg` (security boundary), `sceneState` (pure state and animation planning), `applyScene` (DOM). |
| `src/lesson/prepareLesson.ts` | Opening pipeline: manifest, file references, scenes. |
| `scripts/make-sample-scenes.mjs` | Generates the sample lesson's SVGs. |
| `src/shell/` | Platform adapters: fullscreen, menu events, the `LessonHost` bridge. |
| `src/ui/` | Sidebar, control bar, branding. |
| `src/config/` | User-tunable configuration (branding, theme). |
| `lessons/` | Sample lesson source, plus `build/` with the packaged sample (committed; a test checks it is up to date). |
| `assets/` | Official brand source files. Do not modify them. Derived variants go in `public/branding/`. |
| `tests/` | Vitest tests. `tests/fixtures/package-paths.json` is shared with the Rust tests. |
| `docs/` | Specification, architecture, shortcuts. |

## Rules that must hold

1. **Each step's state is self-contained.** What is rendered is a pure
   function of `(topicIndex, stepIndex)`. Each step describes its complete
   state, never a change from the previous step. Animations only travel
   from the previous step's state to this one, and only for a +1 step
   (`entryBetween`). The resting state is always applied first, and
   animations never use `fill`, so cancelling one is always safe.
2. **Lesson content is untrusted data.** Only the Rust shell touches lesson
   files. Any change to the package rules goes in `spec/package-rules.json`,
   and in both `check_entry_path` (Rust) and `checkEntryPath` (TS), with a
   new case in the shared fixture. Never use `dangerouslySetInnerHTML`.
   Never evaluate lesson scripts. Lesson SVG reaches the DOM only as nodes
   produced by `sanitizeSvg()` (via `prepareScene`), never as markup
   strings. Every manifest goes through `parseLessonManifest()`.
3. **Use logical stage coordinates.** Content, and later annotations, use the
   1920×1080 logical canvas from `stageGeometry.ts`. Never use window pixels.
4. **Keep state separate from rendering.** Navigation logic stays in pure
   functions with unit tests. Components stay thin.
5. **Keep dependencies minimal.** Do not add a library when a small typed
   function will do. Do not add servers, databases, accounts, analytics or
   network access.
6. **Do not invent or redraw the logo.** Use the official file in
   `assets/`. `scripts/make-logo-variants.py` derives the light-theme copy
   (resized only) and the dark-theme copy (lettering recoloured only). Keep
   the logo small, static and dimmed.
7. **No fake functionality.** Do not add buttons or menus for features that
   are not implemented.
8. **Use theme colours.** All UI colours come from the CSS variables in
   `src/styles/app.css`, defined for both `dark` and `light`. Never
   hard-code a colour in a component or a rule.

## Navigation semantics

- `→` / `←` move between steps within the current topic and stop at its
  first and last step.
- `↓` / `↑` change topic and always land on step 1 of that topic.
- Clicking a topic in the sidebar works like `goToTopic`. Clicking the topic
  already shown does nothing.
- Auto-repeated keydown events are ignored.
- A plain left click on the stage content advances one step (`isAdvanceClick`
  in `Stage.tsx`). While drawing, App passes `onContentClick={undefined}`,
  so drawing never advances.
- Annotations are stored in stage coordinates and rendered inside the
  stage. Never store window pixels. They are cleared on every topic
  change.
- When adding a shortcut, update `commandForKey`, `SHORTCUTS` (the in-app
  panel) and `docs/keyboard-shortcuts.md`.
