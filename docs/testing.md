# Testing

```sh
npm test            # everything: vitest (web, CLI) + cargo test (Rust shell)
npm run test:web    # vitest only
npm run test:rust   # Rust only
npm run typecheck
```

## Automated coverage

| Requirement | Where it is tested |
| --- | --- |
| Step navigation forward and backward, stopping at boundaries | `tests/navigation.test.ts`, `tests/App.test.tsx` |
| Topic navigation (always lands on step 1) | `tests/navigation.test.ts`, `tests/App.test.tsx` |
| Direct sidebar navigation | `tests/App.test.tsx`, `tests/e2e-sample.test.tsx` |
| Fullscreen switching, Esc order, chrome hidden | `tests/App.test.tsx`, `tests/annotation.test.tsx` (Fullscreen API mocked) |
| Annotation alignment at any size | `tests/strokes.test.ts` (half size, full size, letterboxed → same stage point) |
| Annotation behaviour (persist within a topic, clear on topic change, C, Esc, no advance) | `tests/annotation.test.tsx` |
| Animation restoration: the same state whether a step is reached forward, backward or by a jump | `tests/e2e-sample.test.tsx` (the real sample lesson), `tests/presentation.test.tsx` |
| Animation planning (fades, transforms, waypoint motion, snap rules) | `tests/sceneState.test.ts` |
| Invalid lesson rejection: manifest | `tests/validate.test.ts`, `tests/Root.test.tsx` |
| Invalid lesson rejection: archive (traversal, ZIP bombs, symlinks, duplicates, types, sizes) | `src-tauri/src/package.rs` tests |
| SVG safety (sanitiser and author lint) | `tests/svg.test.ts` |
| Asset protocol (only package files, byte ranges, traversal → 404) | `src-tauri/src/assets.rs` tests |
| Rust and TypeScript path rules agree | `tests/fixtures/package-paths.json` used by both |
| CLI init / validate / pack, deterministic packages | `tests/cli.test.ts` |
| Offline operation (no remote URLs, no sockets, CSP allows no network origins) | `tests/offline.test.ts` |
| Video (start, Space, R, autoplay off, blocked autoplay → ▶) | `tests/presentation.test.tsx` |

jsdom has no layout engine and no media playback. Real rendering, timing
and input are covered by the manual checks below.

## Checked on the built app (macOS, v0.5.0)

- The app launches. The welcome screen, Recent and theme rendering work.
- Opening via Finder-style "open with" works, including at a cold start
  (a race was found and fixed in Phase 3).
- A malicious package is rejected with reasons, and nothing is written
  outside the cache.
- Scenes render in WebKit: transforms, rotation, group highlight glow,
  theme colours.
- Images are served through `nwlesson://`.
- The window title and size stay the same across the welcome screen and
  different lessons.
- The release app opens no network sockets.
- The `.dmg` verifies, mounts and contains the 0.5.0 app, which launches
  from it.

## Manual checklist (needs a person at the keyboard)

WKWebView cannot be driven by an automated browser driver on macOS, so
check these by hand after each release build. Use the sample lesson
(`lessons/build/packet-travel.nwlesson`).

- [ ] **Navigation:** → ← through Network Overview; ↓ ↑ between topics;
      click topics in the sidebar; a click on the slide advances.
- [ ] **Animation:** Packet Forwarding → → → shows the packet growing,
      travelling through the switch to R1 while the routing table appears,
      then on to R2 and the server. ← snaps back exactly. R replays.
- [ ] **Latency:** the packet crosses and the clock hand turns around the
      clock's centre.
- [ ] **Fullscreen:** F enters and leaves. S shows the topic list as an
      overlay. Esc leaves.
- [ ] **Annotation:** I, draw with the trackpad and the mouse, → ← (the
      drawing stays), F (still aligned), ↓ (cleared), C, Esc.
- [ ] **Themes:** T switches. Diagrams are readable in dark and light, and
      the title bar follows.
- [ ] **Video:** open a lesson with a video step (an H.264 MP4). It plays
      when reached with a key. Space pauses. R restarts. Opening a lesson
      directly on a video step shows ▶.
- [ ] **Opening:** ⌘O dialog, drag and drop, Finder double-click, Recent,
      ⇧⌘W back to the welcome screen.
- [ ] **OBS:** see the test-take checklist in [obs-recording.md](obs-recording.md).
