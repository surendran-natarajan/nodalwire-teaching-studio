import { useEffect, useRef } from "react";
import { commandForKey, type AppCommand } from "./keyboard.ts";

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/** Subscribe to global presentation shortcuts. */
export function useKeyboardShortcuts(onCommand: (command: AppCommand) => void): void {
  // Keep the latest callback without re-subscribing on every render.
  const handlerRef = useRef(onCommand);
  handlerRef.current = onCommand;

  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target)) return;
      const command = commandForKey(event);
      if (!command) return;
      event.preventDefault();
      // Holding a key must not machine-gun through steps or toggle repeatedly.
      if (event.repeat) return;
      handlerRef.current(command);
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
}
