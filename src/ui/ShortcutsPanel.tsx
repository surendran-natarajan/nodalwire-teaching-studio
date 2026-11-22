import { SHORTCUTS } from "../navigation/keyboard.ts";

interface ShortcutsPanelProps {
  readonly onClose: () => void;
}

/** Compact keyboard-shortcut reference. Opened with ?, Help menu or ⌘/. */
export function ShortcutsPanel({ onClose }: ShortcutsPanelProps) {
  return (
    <div className="shortcuts-backdrop" onMouseDown={onClose} data-testid="shortcuts-panel">
      <div
        className="shortcuts-panel"
        role="dialog"
        aria-label="Keyboard shortcuts"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="shortcuts-header">
          <span>Keyboard shortcuts</span>
          <button type="button" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        {SHORTCUTS.map(({ group, items }) => (
          <section key={group}>
            <h3>{group}</h3>
            <dl>
              {items.map((item) => (
                <div className="shortcuts-row" key={item.description}>
                  <dt>
                    {item.keys.map((k) => (
                      <kbd key={k}>{k}</kbd>
                    ))}
                  </dt>
                  <dd>{item.description}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        <p className="shortcuts-footnote">Drawings stay while you change steps and clear when the topic changes.</p>
      </div>
    </div>
  );
}
