# AGENTS.md — guidance for coding agents

NodalWire Teaching Studio is an offline desktop **presentation runtime** for
prebuilt lesson packages (`.nwlesson`). It is used live while recording with
OBS. It is not a slide editor.

## Current status

- **Phase 1 (Foundation): done.** Window, 16:9 stage, sidebar, two-level
  navigation, fullscreen, branding placeholder, sample lesson (text only).
- Phase 2 (packages): `.nwlesson` ZIP loading, validation, asset resolution.
- Phase 3 (presentation): SVG scenes, declarative animation, images, video.
- Phase 4 (annotation): drawing layer, `I` / `Esc` / `C`.
- Phase 5 (testing and packaging).

Do not start a later phase until the user asks.

## Commands

```sh
npm install
npm test             # vitest (unit and jsdom integration tests)
npm run typecheck    # strict tsc
npm run dev          # web-only dev server at http://localhost:1420
npm run tauri:dev    # desktop app with hot reload (needs Rust)
npm run tauri:build  # release .app and .dmg in src-tauri/target/release/bundle
```

Rust is required for Tauri commands. If `cargo` is not on PATH, use
`export PATH="$HOME/.cargo/bin:$PATH"`.

Run `npm test` and `npm run typecheck` before you finish any change.

## Layout

| Path | Responsibility |
| --- | --- |
| `src-tauri/` | Desktop shell (Rust). Keep it minimal; add native code only when the web layer cannot do the job. |
| `src/lesson/` | Manifest types (`types.ts`) and the validator (`validate.ts`). |
| `src/navigation/` | Pure navigation reducer, key mapping, and the keyboard hook. |
| `src/presentation/` | Stage geometry and fit, and step rendering. |
| `src/shell/` | Platform adapters (fullscreen: Tauri or browser fallback). |
| `src/ui/` | Sidebar, control bar, branding. |
| `src/config/` | User-tunable configuration (branding, theme). |
| `lessons/` | Sample lesson sources. They are not part of the app. |
| `assets/` | Official brand source files. Do not modify them. Derived variants go in `public/branding/`. |
| `tests/` | Vitest tests. |
| `docs/` | Specification, architecture, shortcuts. |

## Rules that must hold

1. **Each step's state is self-contained.** What is rendered is a pure
   function of `(topicIndex, stepIndex)`. Each step describes its complete
   state, never a change from the previous step. Animations (Phase 3) run
   from the step's defined start state to its end state. This is what makes
   backward navigation deterministic.
2. **Lesson content is untrusted data.** Never use `dangerouslySetInnerHTML`.
   Never evaluate lesson scripts. Never inline lesson SVG without
   sanitising it. Every manifest goes through `parseLessonManifest()`.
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
  in `Stage.tsx`). Phase 4 must pass `onContentClick={undefined}` while
  annotation mode is active, so that drawing never advances.
- When adding a shortcut, update `commandForKey`, `SHORTCUTS` (the in-app
  panel) and `docs/keyboard-shortcuts.md`.
