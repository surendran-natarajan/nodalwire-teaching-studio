# Keyboard shortcuts

| Key | Action | Status |
| --- | --- | --- |
| `→` | Next teaching step (stops at the last step of the topic) | ✅ Phase 1 |
| `←` | Previous teaching step (stops at the first step) | ✅ Phase 1 |
| `↓` | Next topic, starting at its first step | ✅ Phase 1 |
| `↑` | Previous topic, starting at its first step | ✅ Phase 1 |
| `S` | Show or hide the topic sidebar | ✅ Phase 1 |
| `F` | Toggle fullscreen | ✅ Phase 1 |
| `T` | Switch between the dark and light themes (remembered between sessions) | ✅ Phase 1 |
| `Esc` | Close the shortcuts panel, otherwise exit fullscreen. From Phase 4, it exits annotation mode first. | ✅ Phase 1 |
| `?` | Show or hide the keyboard shortcuts panel | ✅ Phase 1 |
| `⌘/` | Help → Keyboard Shortcuts (native menu) | ✅ Phase 1 |
| `I` | Enter annotation mode | ⏳ Phase 4 |
| `C` | Clear annotations | ⏳ Phase 4 |

The shortcuts panel can also be opened with the `?` button in the control
bar. The list in the panel comes from `SHORTCUTS` in
`src/navigation/keyboard.ts`. A test checks that every key it lists is
actually bound.

Notes:

- Shortcuts are ignored while ⌘, Ctrl or ⌥ is held, so system shortcuts
  such as ⌘Q keep working.
- Holding a key down does not repeat the action.
- In fullscreen the sidebar opens as an overlay. Choosing a topic closes it.
- When the last step of a topic is shown, the control bar displays the hint
  "↓ next topic".
