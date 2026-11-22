# Keyboard shortcuts

| Key | Action | Status |
| --- | --- | --- |
| `→` | Next teaching step (stops at the last step of the topic) | ✅ Phase 1 |
| Click | Click on the lesson content: next step, the same as `→` | ✅ Phase 1 |
| `←` | Previous teaching step (stops at the first step) | ✅ Phase 1 |
| `↓` | Next topic, starting at its first step | ✅ Phase 1 |
| `↑` | Previous topic, starting at its first step | ✅ Phase 1 |
| `R` | Replay the current step: re-run its animation and restart its video | ✅ Phase 3 |
| `Space` | Play or pause the step's video | ✅ Phase 3 |
| `S` | Show or hide the topic sidebar | ✅ Phase 1 |
| `F` | Toggle fullscreen | ✅ Phase 1 |
| `T` | Switch between the dark and light themes (remembered between sessions) | ✅ Phase 1 |
| `Esc` | In order: close the shortcuts panel, then stop drawing, then exit fullscreen | ✅ |
| `?` | Show or hide the keyboard shortcuts panel | ✅ Phase 1 |
| `⌘/` | Help → Keyboard Shortcuts (native menu) | ✅ Phase 1 |
| `⌘O` | File → Open Lesson… | ✅ Phase 2 |
| `⇧⌘W` | File → Close Lesson (back to the welcome screen) | ✅ Phase 2 |
| `I` | Start drawing on the slide (press `I` again or `Esc` to stop) | ✅ Phase 4 |
| `C` | Clear the drawings | ✅ Phase 4 |

The shortcuts panel can also be opened with the `?` button in the control
bar. The list in the panel comes from `SHORTCUTS` in
`src/navigation/keyboard.ts`. A test checks that every key it lists is
actually bound.

Notes:

- Shortcuts are ignored while ⌘, Ctrl or ⌥ is held, so system shortcuts
  such as ⌘Q keep working.
- Holding a key down does not repeat the action.
- Scene animations play only when advancing by one step (→ or a click).
  Every other navigation snaps instantly to the step's exact state.
- Click-to-advance responds only to a plain left click on the 16:9 content.
  Right-clicks, modified clicks (⌘/Ctrl/⌥/⇧), and clicks on the letterbox
  bars, sidebar or controls are ignored. So are clicks on interactive lesson
  elements (links, buttons, video, or anything marked `data-no-advance`).
  In drawing mode, clicks draw instead of advancing; the arrow keys still
  navigate.
- In fullscreen the sidebar opens as an overlay. Choosing a topic closes it.
- When the last step of a topic is shown, the control bar displays the hint
  "↓ next topic".
- Drawings stay while you move between the steps of a topic and are
  cleared when the topic changes. Clearing never changes the lesson.
- The ✎ and ⌫ buttons in the control bar do the same as `I` and `C`.
